import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { StellarService } from "../stellar/stellar.service";
import { VerificationService } from "../verification/verification.service";
import { ApiError } from "../common/api-error";
import { sha256Hex } from "../domain/hash";
import { guardDecision, levelLabel } from "../domain/verdict";
import type { GuardResult } from "@proofmark/shared";

@Injectable()
export class GuardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stellar: StellarService,
    private readonly verification: VerificationService,
  ) {}

  async inspect(body: { unsignedTxXdr: string; network: "testnet" | "mainnet"; sourceAccount?: string; demoLabel?: string }): Promise<GuardResult> {
    if (!body.unsignedTxXdr || typeof body.unsignedTxXdr !== "string") {
      throw new ApiError(400, "INVALID_TX", "We couldn't read this transaction.");
    }
    const network = body.network ?? "testnet";
    const footprint = await this.stellar.simulateFootprint(body.unsignedTxXdr);

    const contracts = [] as GuardResult["contracts"];
    for (const c of footprint) {
      const resolved = await this.verification.resolveAndEnsureForGuard(network, c.contractId, { wasmHash: c.wasmHash, isBuiltIn: c.isBuiltIn });
      contracts.push({
        contractId: resolved.contract.id,
        wasmHash: resolved.contract.wasmHash,
        level: resolved.verdict.level,
        label: resolved.verdict.label,
        reason: resolved.verdict.reason,
        isBuiltIn: resolved.contract.isBuiltIn,
      });
    }

    // order: invoked contract first already from stellar service; then worst level
    const rank: Record<string, number> = { MISMATCH: 0, NONE: 1, ATTESTED: 2, MATCHED: 3, BUILT_IN: 4 };
    const [first, ...rest] = contracts;
    const ordered = first ? [first, ...rest.sort((a, b) => (rank[a.level] ?? 9) - (rank[b.level] ?? 9))] : [];

    const decision = guardDecision(ordered);
    const checkedAt = new Date().toISOString();
    const unsignedTxXdrHash = sha256Hex(body.unsignedTxXdr);
    const blockedBy = ordered.filter((c) => c.level === "MISMATCH" || c.level === "NONE").map((c) => c.contractId);

    const inspection = await this.prisma.guardInspection.create({
      data: {
        network,
        xdrSha256: unsignedTxXdrHash,
        contracts: ordered as any,
        decision: decision.decision as any,
        source: body.demoLabel ? "demo" : "api",
      } as any,
    });

    return {
      inspectionId: inspection.id,
      network,
      decision: decision.decision,
      summary: decision.summary,
      contracts: ordered,
      blockedBy,
      checkedAt,
      unsignedTxXdrHash,
    };
  }

  async markSubmitted(id: string, txHash: string) {
    const existing = await this.prisma.guardInspection.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "NOT_FOUND", "Inspection not found.");
    await this.prisma.guardInspection.update({ where: { id }, data: { txHash } });
    return { ok: true as const };
  }
}
