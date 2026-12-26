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

  async resolveContract(network: Network, id: string): Promise<{ contractId: string; justChecked: boolean }> {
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
      if (!hasVerdict) {
        await this.verdictStore.storeBuiltInVerdict(network, trimmed);
        return { contractId: contract.contractId, justChecked: true };
      }
    }
    // First time we see this contract, or its code was upgraded: check the code it runs now.
    if (info.wasmHash && !(await this.verdictStore.findVerdict(network, contract.contractId, info.wasmHash))) {
      await this.checkRunner.runChecks(network, contract.contractId, info.wasmHash, { forceRebuild: false });
      return { contractId: contract.contractId, justChecked: true };
    }
    return { contractId: contract.contractId, justChecked: false };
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
  // pick up fields (like source_repo) without a fresh database. gitCommit is left out on
  // purpose: a contract can claim any commit, so it only comes from GitHub's signed record.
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
        build: buildJson,
      },
      create: {
        hash: wasmHash,
        network,
        sizeBytes: bytes.length,
        sourceRepo: meta.sourceRepo,
        homeDomain: meta.homeDomain,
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
    // Contract.wasmHash references Wasm.hash, so the Wasm row must exist first.
    if (info.wasmHash) await this.ensureWasmRecord(network, info.wasmHash);
    const contract = await this.prisma.contract.upsert({
      where: { network_contractId: { network, contractId } },
      update: { wasmHash: info.wasmHash, isBuiltIn: info.isBuiltIn },
      create: { network, contractId, wasmHash: info.wasmHash, isBuiltIn: info.isBuiltIn },
    });

    if (info.isBuiltIn) {
      const verdict = await this.verdictStore.currentVerdict(network, contractId, null);
      return { contract: toContractInfo({ ...contract, isBuiltIn: true, wasmHash: null }), verdict, previousCode: null };
    }
    if (!info.wasmHash) {
      const verdict = await this.verdictStore.currentVerdict(network, contractId, null);
      return { contract: toContractInfo(contract), verdict, previousCode: null };
    }

    const stored = await this.verdictStore.findVerdict(network, contractId, info.wasmHash);
    const retry = stored?.level === "NONE" && (await this.checkRunner.shouldRetry(network, info.wasmHash));
    if (!stored || retry) {
      await this.checkRunner.runChecks(network, contractId, info.wasmHash, { forceRebuild: false });
    }
    const verdict = await this.verdictStore.currentVerdict(network, contractId, info.wasmHash);
    const fresh = await this.prisma.contract.findUniqueOrThrow({
      where: { network_contractId: { network, contractId } },
    });
    const previousCode = await this.verdictStore.previousCode(network, contractId, info.wasmHash);
    return { contract: toContractInfo(fresh), verdict, previousCode };
  }
}
