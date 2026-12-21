import { Injectable } from "@nestjs/common";
import type { CheckRun } from "@prisma/client";
import type { CheckMethod, Level, Network, Verdict } from "@proofmark/shared";
import { env } from "../config";
import { sha256Hex } from "../domain/hash";
import { deriveLevel, levelLabel, levelReason } from "../domain/verdict";
import { PrismaService } from "../prisma/prisma.service";
import { type RecordableLevel, StellarService } from "../stellar/stellar.service";
import { asRecord, toInputJson, toVerdict } from "./verification.mappers";

const BUILTIN_WASM_PLACEHOLDER = "builtin-stellar-asset-contract";
const CHECK_METHODS: readonly CheckMethod[] = [
  "META_PARSE",
  "SEP55_ATTESTATION",
  "SEP58_REBUILD",
  "STELLAR_EXPERT",
];

@Injectable()
export class VerdictStoreService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stellar: StellarService,
  ) {}

  async latestCheck(network: Network, wasmHash: string, method: CheckMethod): Promise<CheckRun | null> {
    return this.prisma.checkRun.findFirst({
      where: { network, wasmHash, method },
      orderBy: { createdAt: "desc" },
    });
  }

  async latestChecks(network: Network, wasmHash: string): Promise<CheckRun[]> {
    const out: CheckRun[] = [];
    for (const method of CHECK_METHODS) {
      const row = await this.latestCheck(network, wasmHash, method);
      if (row) out.push(row);
    }
    return out;
  }

  async currentVerdict(network: Network, contractId: string | null, wasmHash: string | null): Promise<Verdict> {
    const row = contractId
      ? await this.prisma.verdict.findFirst({ where: { network, contractId }, orderBy: { checkedAt: "desc" } })
      : wasmHash
        ? await this.prisma.verdict.findFirst({ where: { network, wasmHash }, orderBy: { checkedAt: "desc" } })
        : null;
    if (row) return toVerdict(row);
    if (contractId) {
      const contract = await this.prisma.contract.findUnique({
        where: { network_contractId: { network, contractId } },
      });
      if (contract?.isBuiltIn) {
        return {
          level: "BUILT_IN",
          label: levelLabel("BUILT_IN"),
          reason: levelReason("BUILT_IN"),
          checkedAt: new Date().toISOString(),
          staleness: "fresh",
        };
      }
    }
    return {
      level: "NONE",
      label: levelLabel("NONE"),
      reason: levelReason("NONE"),
      checkedAt: new Date().toISOString(),
      staleness: "fresh",
    };
  }

  async refreshVerdict(network: Network, contractId: string | null, wasmHash: string | null): Promise<void> {
    if (!wasmHash) return;
    const wasm = await this.prisma.wasm.findUnique({ where: { hash: wasmHash } });
    const checks = await this.latestChecks(network, wasmHash);
    const prev = await this.prisma.verdict.findFirst({
      where: { network, wasmHash },
      orderBy: { checkedAt: "desc" },
    });
    const level = deriveLevel(
      checks.map((c) => ({ method: c.method, status: c.status, details: asRecord(c.details) })),
      { isBuiltIn: false, previousLevel: prev?.level as Level | undefined },
    );
    const reason = levelReason(level, { sourceRepo: wasm?.sourceRepo, gitCommit: wasm?.gitCommit });
    const checkedAt = new Date();

    let onchainTxHash: string | null = prev?.onchainTxHash ?? null;
    const levelChanged = !prev || prev.level !== level;
    if ((levelChanged || !onchainTxHash) && network === "testnet" && level !== "BUILT_IN") {
      const canonical = JSON.stringify({
        network,
        wasmHash,
        level,
        checks: checks.map((c) => ({ id: c.id, method: c.method, status: c.status })),
      });
      const evidenceSha256 = sha256Hex(canonical);
      const evidenceUri = `${env().PUBLIC_API_URL}/v1/wasm/${network}/${wasmHash}`;
      onchainTxHash = await this.stellar.recordVerdict(
        wasmHash,
        level as RecordableLevel,
        evidenceSha256,
        evidenceUri,
      );
    }

    const checksJson = toInputJson(checks.map((c) => ({ id: c.id, method: c.method, status: c.status })));
    if (contractId) {
      await this.prisma.verdict.create({
        data: { network, contractId, wasmHash, level, reason, checks: checksJson, checkedAt, onchainTxHash },
      });
      return;
    }

    const contracts = await this.prisma.contract.findMany({ where: { network, wasmHash } });
    for (const contract of contracts) {
      await this.prisma.verdict.create({
        data: {
          network,
          contractId: contract.contractId,
          wasmHash,
          level,
          reason,
          checks: checksJson,
          checkedAt,
          onchainTxHash,
        },
      });
    }
  }

  async storeBuiltInVerdict(network: Network, contractId: string): Promise<Verdict> {
    const checkedAt = new Date();
    const reason = levelReason("BUILT_IN");
    // Verdict.wasmHash references Wasm.hash; built-in SACs share a synthetic placeholder Wasm row.
    await this.prisma.wasm.upsert({
      where: { hash: BUILTIN_WASM_PLACEHOLDER },
      update: { network },
      create: { hash: BUILTIN_WASM_PLACEHOLDER, network, sizeBytes: null },
    });
    await this.prisma.contract.update({
      where: { network_contractId: { network, contractId } },
      data: { isBuiltIn: true, wasmHash: null },
    });
    const verdictRow = await this.prisma.verdict.create({
      data: {
        network,
        contractId,
        wasmHash: BUILTIN_WASM_PLACEHOLDER,
        level: "BUILT_IN",
        reason,
        checks: toInputJson([]),
        checkedAt,
      },
    });
    return toVerdict({
      level: "BUILT_IN",
      reason,
      checkedAt,
      onchainTxHash: verdictRow.onchainTxHash,
    });
  }
}
