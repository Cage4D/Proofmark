import { Injectable } from "@nestjs/common";
import type { Stats } from "@proofmark/shared";
import { PrismaService } from "../prisma/prisma.service";

const DAY_MS = 24 * 60 * 60 * 1000;
const NETWORK = "testnet" as const;

@Injectable()
export class StatsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(now = new Date()): Promise<Stats> {
    const since = new Date(now.getTime() - DAY_MS);
    const [latest, guardChecks24h, guardFlagged24h] = await Promise.all([
      // The newest verdict for each code. Built-in tokens have no custom code to prove.
      this.prisma.verdict.findMany({
        where: { network: NETWORK, level: { not: "BUILT_IN" } },
        orderBy: [{ wasmHash: "asc" }, { checkedAt: "desc" }],
        distinct: ["wasmHash"],
        select: { level: true },
      }),
      this.prisma.guardInspection.count({ where: { network: NETWORK, createdAt: { gte: since } } }),
      this.prisma.guardInspection.count({ where: { network: NETWORK, createdAt: { gte: since }, decision: { not: "OK" } } }),
    ]);

    return {
      codesChecked: latest.length,
      codesWithProof: latest.filter((v) => v.level === "MATCHED" || v.level === "ATTESTED").length,
      guardChecks24h,
      guardFlagged24h,
    };
  }
}
