import { Injectable } from "@nestjs/common";
import type { Network } from "@proofmark/shared";
import { ApiError } from "../common/api-error";
import { isContractId } from "../domain/hash";
import { parseContractMeta, parseMetaEntriesFromWasm } from "../domain/meta";
import { PrismaService } from "../prisma/prisma.service";
import { StellarService } from "../stellar/stellar.service";
import { CheckRunnerService } from "./check-runner.service";
import { VerdictStoreService } from "./verdict-store.service";
import { toContractInfo, toNullableInputJson } from "./verification.mappers";

@Injectable()
export class ContractResolverService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stellar: StellarService,
    private readonly checkRunner: CheckRunnerService,
    private readonly verdictStore: VerdictStoreService,
  ) {}

  async resolveContract(network: Network, id: string): Promise<{ contractId: string }> {
    const trimmed = id.trim();
    if (!isContractId(trimmed)) throw new ApiError(400, "BAD_REQUEST", "Invalid contract id.");
    const info = await this.stellar.getContractWasmHash(network, trimmed);
    // Contract.wasmHash references Wasm.hash, so the Wasm row must exist first.
    if (info.wasmHash) await this.ensureWasmRecord(network, info.wasmHash);
    const contract = await this.prisma.contract.upsert({
      where: { network_contractId: { network, contractId: trimmed } },
      update: { wasmHash: info.wasmHash, isBuiltIn: info.isBuiltIn },
      create: { network, contractId: trimmed, wasmHash: info.wasmHash, isBuiltIn: info.isBuiltIn },
    });
    if (!info.wasmHash && info.isBuiltIn) {
      const hasVerdict = await this.prisma.verdict.findFirst({
        where: { network, contractId: contract.contractId },
      });
      if (!hasVerdict) await this.verdictStore.storeBuiltInVerdict(network, trimmed);
    }
    // A contract seen for the first time runs its checks inside ensureWasmRecord before this
    // row exists, so derive and store a verdict now instead of waiting for a rebuild callback.
    if (info.wasmHash) {
      const hasVerdict = await this.prisma.verdict.findFirst({
        where: { network, contractId: contract.contractId },
      });
      if (!hasVerdict) await this.verdictStore.refreshVerdict(network, contract.contractId, info.wasmHash);
    }
    return { contractId: contract.contractId };
  }

  async ensureWasmRecord(network: Network, wasmHash: string) {
    const existing = await this.prisma.wasm.findUnique({ where: { hash: wasmHash } });
    if (existing) return existing;

    await this.refreshWasmMeta(network, wasmHash);
    await this.checkRunner.runChecks(network, null, wasmHash, { forceRebuild: false });
    return this.prisma.wasm.findUniqueOrThrow({ where: { hash: wasmHash } });
  }

  // Re-reads the on-chain Wasm's metadata and overwrites the cached row. Used by
  // "Check again" so rows stored before the parser read every metadata section
  // pick up fields (like source_repo) without a fresh database.
  async refreshWasmMeta(network: Network, wasmHash: string) {
    const bytes = await this.stellar.getWasmBytes(network, wasmHash);
    const entries = parseMetaEntriesFromWasm(bytes);
    const meta = parseContractMeta(entries);
    const buildJson = toNullableInputJson(meta.sep58);
    return this.prisma.wasm.upsert({
      where: { hash: wasmHash },
      update: {
        network,
        sizeBytes: bytes.length,
        sourceRepo: meta.sourceRepo,
        homeDomain: meta.homeDomain,
        gitCommit: meta.gitCommit,
        build: buildJson,
      },
      create: {
        hash: wasmHash,
        network,
        sizeBytes: bytes.length,
        sourceRepo: meta.sourceRepo,
        homeDomain: meta.homeDomain,
        gitCommit: meta.gitCommit,
        build: buildJson,
      },
    });
  }

  async resolveForGuard(
    network: Network,
    contractId: string,
    known?: { wasmHash: string | null; isBuiltIn: boolean },
  ) {
    const info = known ?? (await this.stellar.getContractWasmHash(network, contractId));
    const contract = await this.prisma.contract.upsert({
      where: { network_contractId: { network, contractId } },
      update: { wasmHash: info.wasmHash, isBuiltIn: info.isBuiltIn },
      create: { network, contractId, wasmHash: info.wasmHash, isBuiltIn: info.isBuiltIn },
    });

    if (info.isBuiltIn) {
      await this.verdictStore.storeBuiltInVerdict(network, contractId);
      const verdict = await this.verdictStore.currentVerdict(network, contractId, null);
      return { contract: toContractInfo({ ...contract, isBuiltIn: true, wasmHash: null }), verdict };
    }
    if (!info.wasmHash) {
      const verdict = await this.verdictStore.currentVerdict(network, contractId, null);
      return { contract: toContractInfo(contract), verdict };
    }

    await this.ensureWasmRecord(network, info.wasmHash);
    await this.checkRunner.runChecks(network, contractId, info.wasmHash, { forceRebuild: false });
    const verdict = await this.verdictStore.currentVerdict(network, contractId, info.wasmHash);
    const fresh = await this.prisma.contract.findUniqueOrThrow({
      where: { network_contractId: { network, contractId } },
    });
    return { contract: toContractInfo(fresh), verdict };
  }
}
