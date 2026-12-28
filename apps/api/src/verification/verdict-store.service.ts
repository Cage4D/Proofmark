import { Injectable } from "@nestjs/common";
import type { CheckRun } from "@prisma/client";
import type { Check, CheckMethod, Network, PreviousCode, RecordedEvidence, Verdict } from "@proofmark/shared";
import { env } from "../config";
import { type EvidenceCheck, evidenceDocument } from "../domain/evidence";
import { sha256Hex } from "../domain/hash";
import { deriveVerdict, levelLabel, levelReason, UNSETTLED_STATUSES } from "../domain/verdict";
import { PrismaService } from "../prisma/prisma.service";
import { type RecordableLevel, StellarService } from "../stellar/stellar.service";
import { asRecord, toCheck, toInputJson, toVerdict } from "./verification.mappers";

export const BUILTIN_WASM_PLACEHOLDER = "builtin-stellar-asset-contract";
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

  /** What to show for each method: the newest check, or the last finished one if the newest couldn't finish. */
  async shownChecks(network: Network, wasmHash: string): Promise<Check[]> {
    const [latest, settled] = await Promise.all([
      this.latestChecks(network, wasmHash),
      this.settledChecks(network, wasmHash),
    ]);
    return latest.map((check) => {
      const finished = check.status === "ERROR" && settled.find((s) => s.method === check.method);
      if (!finished) return toCheck(check);
      return { ...toCheck(finished), unfinishedRetry: { at: check.createdAt.toISOString(), summary: check.summary ?? "" } };
    });
  }

  /** For each method, the newest check that reached an answer. */
  async settledChecks(network: Network, wasmHash: string): Promise<CheckRun[]> {
    const rows = await Promise.all(
      CHECK_METHODS.map((method) =>
        this.prisma.checkRun.findFirst({
          where: { network, wasmHash, method, status: { notIn: [...UNSETTLED_STATUSES] } },
          orderBy: { createdAt: "desc" },
        }),
      ),
    );
    return rows.filter((row): row is CheckRun => row !== null);
  }

  /** The verdict stored for this contract while it ran exactly this code. */
  findVerdict(network: Network, contractId: string, wasmHash: string) {
    return this.prisma.verdict.findFirst({
      where: { network, contractId, wasmHash },
      orderBy: { checkedAt: "desc" },
    });
  }

  /** The last different code we checked at this address, if the contract has been upgraded since. */
  async previousCode(network: Network, contractId: string, wasmHash: string | null): Promise<PreviousCode | null> {
    if (!wasmHash) return null;
    const row = await this.prisma.verdict.findFirst({
      where: { network, contractId, wasmHash: { notIn: [wasmHash, BUILTIN_WASM_PLACEHOLDER] } },
      orderBy: { checkedAt: "desc" },
    });
    return row ? { wasmHash: row.wasmHash, level: row.level, lastCheckedAt: row.checkedAt.toISOString() } : null;
  }

  private async derive(network: Network, wasmHash: string) {
    const wasm = await this.prisma.wasm.findUnique({ where: { hash: wasmHash } });
    const checks = await this.settledChecks(network, wasmHash);
    const sourceUri = asRecord(wasm?.build)?.source_uri;
    const verdict = deriveVerdict(
      checks.map((c) => ({ method: c.method, status: c.status, details: asRecord(c.details) })),
      { sourceRepo: wasm?.sourceRepo, sourceUri: typeof sourceUri === "string" ? sourceUri : null },
    );
    return { checks, ...verdict };
  }

  async currentVerdict(network: Network, contractId: string | null, wasmHash: string | null): Promise<Verdict> {
    // Always look a verdict up by the code it is about. An upgraded contract runs different
    // code at the same address, and the old verdict says nothing about it.
    const row = wasmHash
      ? await this.prisma.verdict.findFirst({ where: { network, wasmHash }, orderBy: { checkedAt: "desc" } })
      : contractId
        ? await this.prisma.verdict.findFirst({
            where: { network, contractId, wasmHash: BUILTIN_WASM_PLACEHOLDER },
            orderBy: { checkedAt: "desc" },
          })
        : null;
    if (row) return toVerdict(row);
    if (wasmHash) {
      const { level, reason } = await this.derive(network, wasmHash);
      return toVerdict({ level, reason, checkedAt: new Date(), onchainTxHash: null });
    }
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

  /**
   * Work out the verdict for this code, store it for every contract that runs it, and write it
   * on-chain when it changed. With `syncOnchain`, also rewrite an on-chain record that is missing
   * or points somewhere other than this API.
   */
  async refreshVerdict(
    network: Network,
    contractId: string | null,
    wasmHash: string | null,
    opts: { syncOnchain?: boolean } = {},
  ): Promise<void> {
    if (!wasmHash) return;
    const contractIds = contractId
      ? [contractId]
      : (await this.prisma.contract.findMany({ where: { network, wasmHash } })).map((c) => c.contractId);
    // Code nobody runs yet: there is no contract to store a verdict for, so don't record one either.
    if (contractIds.length === 0) return;

    const { checks, level, reason } = await this.derive(network, wasmHash);
    const prev = await this.prisma.verdict.findFirst({
      where: { network, wasmHash },
      orderBy: { checkedAt: "desc" },
    });

    let onchainTxHash = prev?.onchainTxHash ?? null;
    if (network === "testnet" && level !== "BUILT_IN") {
      const evidenceUri = `${env().PUBLIC_API_URL}/v1/wasm/${network}/${wasmHash}`;
      const changed = !prev || prev.level !== level || !onchainTxHash;
      // "No proof yet" while the first rebuild is still running isn't an answer worth recording.
      const waiting = level === "NONE" && (await this.hasActiveCheck(network, wasmHash));
      if (!waiting && (changed || (opts.syncOnchain && !(await this.isRecorded(wasmHash, level, evidenceUri))))) {
        const evidence = evidenceDocument({ network, wasmHash, level, checks });
        const txHash = await this.stellar.recordVerdict(wasmHash, level, sha256Hex(evidence), evidenceUri);
        // If the write failed, an old transaction for a different level must not be shown as this one's record.
        onchainTxHash = txHash ?? (changed ? null : onchainTxHash);
      }
    }

    const checksJson = toInputJson(checks.map((c) => ({ id: c.id, method: c.method, status: c.status })));
    const checkedAt = new Date();
    for (const id of contractIds) {
      await this.prisma.verdict.create({
        data: { network, contractId: id, wasmHash, level, reason, checks: checksJson, checkedAt, onchainTxHash },
      });
    }
  }

  /** The text whose hash is in this code's latest on-chain record, so that anyone can check the hash. */
  async recordedEvidence(network: Network, wasmHash: string): Promise<RecordedEvidence | null> {
    const latest = await this.prisma.verdict.findFirst({ where: { network, wasmHash }, orderBy: { checkedAt: "desc" } });
    if (!latest?.onchainTxHash) return null;
    // Later verdicts keep pointing at this transaction while the level stays the same, but their
    // checks are newer. The first one is what was hashed.
    const recorded = await this.prisma.verdict.findFirst({
      where: { network, wasmHash, onchainTxHash: latest.onchainTxHash },
      orderBy: { checkedAt: "asc" },
    });
    if (!recorded) return null;
    const checks = recorded.checks as unknown as EvidenceCheck[];
    const document = evidenceDocument({ network, wasmHash, level: recorded.level, checks });
    return { document, sha256: sha256Hex(document), txHash: latest.onchainTxHash };
  }

  private async hasActiveCheck(network: Network, wasmHash: string): Promise<boolean> {
    const row = await this.latestCheck(network, wasmHash, "SEP58_REBUILD");
    return row?.status === "QUEUED" || row?.status === "RUNNING";
  }

  private async isRecorded(wasmHash: string, level: RecordableLevel, evidenceUri: string): Promise<boolean> {
    const record = await this.stellar.readVerdict(wasmHash);
    // If we couldn't read it, leave the ledger alone rather than write on a guess.
    if (record === "unknown") return true;
    return record !== null && record.level === level && record.evidenceUri === evidenceUri;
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
