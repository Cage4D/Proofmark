import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { VerificationService } from "../verification/verification.service";
import { StellarService } from "../stellar/stellar.service";
import { ApiError } from "../common/api-error";
import { isContractId, isWasmHash, normalizeHash } from "../domain/hash";
import type { LookupResult } from "@proofmark/shared";

@Injectable()
export class LookupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly verification: VerificationService,
    private readonly stellar: StellarService,
  ) {}

  async lookup(q: string, network: "testnet" | "mainnet" = "testnet"): Promise<LookupResult> {
    const value = (q ?? "").trim();
    if (!value) return { kind: "invalid" };

    if (isContractId(value)) {
      try {
        const detail = await this.verification.getContractDetail(network, value);
        return { kind: "contract", network, contractId: detail.contract.id };
      } catch (e) {
        if (e instanceof ApiError && e.code === "NOT_FOUND") return { kind: "not_found", network };
        throw e;
      }
    }

    if (isWasmHash(value)) {
      const hash = normalizeHash(value);
      const wasm = await this.prisma.wasm.findUnique({ where: { hash } });
      if (!wasm) return { kind: "not_found", network };
      return { kind: "wasm", network, wasmHash: hash };
    }

    // name lookup (DB/registry cache): displayName or registry.name
    if (!/^[a-z0-9_\/-]{1,64}$/i.test(value)) return { kind: "invalid" };
    const matches = await this.prisma.contract.findMany({
      where: {
        network,
        OR: [
          { displayName: { equals: value, mode: "insensitive" } },
        ],
      },
      take: 10,
    });

    // also search registry json name field via raw-ish fallback: simple contains on displayName; 
    // registry JSON name matching handled by seed naming convention.
    const named = matches.length > 0 ? matches : await this.prisma.contract.findMany({
      where: { network, displayName: { contains: value, mode: "insensitive" } },
      take: 10,
    });

    if (named.length === 0) {
      // Registry name (SEP-58 Registry contract): simulate fetch_contract_id.
      const hit = network === "testnet" ? await this.stellar.registryLookup(value) : null;
      if (hit) {
        try {
          const detail = await this.verification.getContractDetail(network, hit.contractId);
          return { kind: "contract", network, contractId: detail.contract.id };
        } catch (e) {
          if (e instanceof ApiError && e.code === "NOT_FOUND") return { kind: "not_found", network };
          throw e;
        }
      }
      return { kind: "not_found", network };
    }
    if (named.length === 1) return { kind: "contract", network, contractId: named[0].contractId };
    return {
      kind: "many",
      network,
      matches: named.map((c) => ({ kind: "contract", contractId: c.contractId, displayName: c.displayName })),
    };
  }
}
