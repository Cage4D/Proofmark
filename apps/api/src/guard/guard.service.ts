import { Injectable } from "@nestjs/common";
import type { GuardResult, Level, Network } from "@proofmark/shared";
import { ApiError } from "../common/api-error";
import { sha256Hex } from "../domain/hash";
import { guardDecision } from "../domain/verdict";
import { PrismaService } from "../prisma/prisma.service";
import { StellarService } from "../stellar/stellar.service";
import { toInputJson } from "../verification/verification.mappers";
import { VerificationService } from "../verification/verification.service";

const LEVEL_SORT_RANK: Record<Level, number> = {
  MISMATCH: 0,
  NONE: 1,
  ATTESTED: 2,
  MATCHED: 3,
  BUILT_IN: 4,
};

@Injectable()
export class GuardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stellar: StellarService,
    private readonly verification: VerificationService,
  ) {}

  async inspect(body: {
    unsignedTxXdr: string;
    network: Network;
    sourceAccount?: string;
    demoLabel?: string;
  }): Promise<GuardResult> {
    if (!body.unsignedTxXdr || typeof body.unsignedTxXdr !== "string") {
      throw new ApiError(400, "INVALID_TX", "We couldn't read this transaction.");
    }
    const network: Network = body.network ?? "testnet";
    const { contracts: footprint, moves, unexpected } = await this.stellar.simulateFootprint(body.unsignedTxXdr, network);

    const contracts: GuardResult["contracts"] = [];
    for (const entry of footprint) {
      const resolved = await this.verification.resolveAndEnsureForGuard(network, entry.contractId, {
        wasmHash: entry.wasmHash,
        isBuiltIn: entry.isBuiltIn,
      });
      contracts.push({
        contractId: resolved.contract.id,
        wasmHash: resolved.contract.wasmHash,
        level: resolved.verdict.level,
        label: resolved.verdict.label,
        reason: resolved.verdict.reason,
        isBuiltIn: resolved.contract.isBuiltIn,
        displayName: resolved.contract.displayName,
        previousCode: resolved.previousCode,
      });
    }

    // Invoked contract stays first (already ordered by StellarService); sort the rest by worst level.
    const [first, ...rest] = contracts;
    const ordered = first
      ? [first, ...rest.sort((a, b) => (LEVEL_SORT_RANK[a.level] ?? 9) - (LEVEL_SORT_RANK[b.level] ?? 9))]
      : [];

    const decision = guardDecision(ordered, unexpected);
    const checkedAt = new Date().toISOString();
    const unsignedTxXdrHash = sha256Hex(body.unsignedTxXdr);
    const blockedBy = ordered
      .filter((c) => c.level === "MISMATCH" || c.level === "NONE")
      .map((c) => c.contractId);

    const inspection = await this.prisma.guardInspection.create({
      data: {
        network,
        xdrSha256: unsignedTxXdrHash,
        contracts: toInputJson(ordered),
        decision: decision.decision,
        source: body.demoLabel ? "demo" : "api",
      },
    });

    return {
      inspectionId: inspection.id,
      network,
      decision: decision.decision,
      summary: decision.summary,
      contracts: ordered,
      blockedBy,
      moves,
      unexpected,
      checkedAt,
      unsignedTxXdrHash,
    };
  }

  async markSubmitted(id: string, txHash: string) {
    const existing = await this.prisma.guardInspection.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "NOT_FOUND", "Inspection not found.");
    const hash = txHash.toLowerCase();
    if (existing.txHash) {
      if (existing.txHash === hash) return { ok: true as const };
      throw new ApiError(409, "CONFLICT", "This inspection already has a transaction.");
    }
    // The activity feed shows this as a real transaction, so make sure it is one.
    const inspected = Array.isArray(existing.contracts) ? (existing.contracts as Array<{ contractId?: string }>) : [];
    const landed = await this.stellar.callsOneOf(
      existing.network,
      hash,
      inspected.flatMap((c) => c.contractId ?? []),
    );
    if (landed === null) throw new ApiError(404, "NOT_FOUND", "Stellar doesn't know this transaction yet. Try again in a few seconds.");
    if (!landed) throw new ApiError(400, "INVALID_TX", "This transaction failed or isn't the one we inspected.");
    await this.prisma.guardInspection.update({ where: { id }, data: { txHash: hash } });
    return { ok: true as const };
  }
}
