import { Injectable } from "@nestjs/common";
import type { Wasm } from "@prisma/client";
import type { ContractDetail, Network } from "@proofmark/shared";
import { ApiError } from "../common/api-error";
import { PrismaService } from "../prisma/prisma.service";
import { VerdictStoreService } from "./verdict-store.service";
import { toCheck, toContractInfo, toWasmInfo } from "./verification.mappers";

const MAX_SHARED_CONTRACTS = 20;

@Injectable()
export class ContractDetailService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly verdictStore: VerdictStoreService,
  ) {}

  async buildContractDetail(network: Network, contractId: string): Promise<ContractDetail> {
    const contract = await this.prisma.contract.findUnique({
      where: { network_contractId: { network, contractId } },
    });
    if (!contract) throw new ApiError(404, "NOT_FOUND", "Contract not found.");

    const wasm = contract.wasmHash
      ? await this.prisma.wasm.findUnique({ where: { hash: contract.wasmHash } })
      : null;
    const verdict = await this.verdictStore.currentVerdict(network, contractId, contract.wasmHash);
    const checks = contract.wasmHash ? await this.verdictStore.latestChecks(network, contract.wasmHash) : [];
    const sharedContracts = contract.wasmHash
      ? await this.prisma.contract.findMany({
          where: { network, wasmHash: contract.wasmHash, NOT: { contractId } },
          take: MAX_SHARED_CONTRACTS,
        })
      : [];

    return {
      contract: toContractInfo(contract),
      wasm: wasm ? toWasmInfo(wasm, verdict) : null,
      verdict,
      checks: checks.map(toCheck),
      previousCode: await this.verdictStore.previousCode(network, contractId, contract.wasmHash),
      sharedWith: sharedContracts.map(toContractInfo),
    };
  }

  async buildWasmDetail(network: Network, wasm: Wasm) {
    const verdict = await this.verdictStore.currentVerdict(network, null, wasm.hash);
    const checks = await this.verdictStore.latestChecks(network, wasm.hash);
    const contracts = await this.prisma.contract.findMany({
      where: { network, wasmHash: wasm.hash },
      orderBy: { createdAt: "asc" },
    });
    return {
      wasm: toWasmInfo(wasm, verdict),
      verdict,
      checks: checks.map(toCheck),
      contracts: contracts.map(toContractInfo),
      evidence: await this.verdictStore.recordedEvidence(network, wasm.hash),
    };
  }
}
