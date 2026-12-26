import { Injectable } from "@nestjs/common";
import type { LookupResult, Network } from "@proofmark/shared";
import { ApiError } from "../common/api-error";
import { isContractId, isWasmHash, normalizeHash } from "../domain/hash";
import { PrismaService } from "../prisma/prisma.service";
import { StellarService } from "../stellar/stellar.service";
import { VerificationService } from "../verification/verification.service";

const REGISTRY_NAME_PATTERN = /^[a-z0-9_/-]{1,64}$/i;
const MAX_LOOKUP_MATCHES = 10;

@Injectable()
export class LookupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly verification: VerificationService,
    private readonly stellar: StellarService,
  ) {}

  async lookup(query: string, network: Network = "testnet"): Promise<LookupResult> {
    const value = (query ?? "").trim();
    if (!value) return { kind: "invalid" };

    if (isContractId(value)) {
      return this.lookupContractById(network, value);
    }

    if (isWasmHash(value)) {
      const hash = normalizeHash(value);
      try {
        // Reads the code from Stellar the first time we see this fingerprint.
        await this.verification.getWasmDetail(network, hash);
        return { kind: "wasm", network, wasmHash: hash };
      } catch (error) {
        if (error instanceof ApiError && error.code === "NOT_FOUND") return { kind: "not_found", network };
        throw error;
      }
    }

    if (!REGISTRY_NAME_PATTERN.test(value)) return { kind: "invalid" };

    const exactMatches = await this.prisma.contract.findMany({
      where: {
        network,
        OR: [{ displayName: { equals: value, mode: "insensitive" } }],
      },
      take: MAX_LOOKUP_MATCHES,
    });

    const matches =
      exactMatches.length > 0
        ? exactMatches
        : await this.prisma.contract.findMany({
            where: { network, displayName: { contains: value, mode: "insensitive" } },
            take: MAX_LOOKUP_MATCHES,
          });

    if (matches.length === 0) {
      const hit = network === "testnet" ? await this.stellar.registryLookup(value) : null;
      if (hit) {
        return this.lookupContractById(network, hit.contractId);
      }
      return { kind: "not_found", network };
    }

    if (matches.length === 1) {
      return { kind: "contract", network, contractId: matches[0].contractId };
    }

    return {
      kind: "many",
      network,
      matches: matches.map((c) => ({ kind: "contract", contractId: c.contractId, displayName: c.displayName })),
    };
  }

  private async lookupContractById(network: Network, contractId: string): Promise<LookupResult> {
    try {
      const detail = await this.verification.getContractDetail(network, contractId);
      return { kind: "contract", network, contractId: detail.contract.id };
    } catch (error) {
      if (error instanceof ApiError && error.code === "NOT_FOUND") return { kind: "not_found", network };
      throw error;
    }
  }
}
