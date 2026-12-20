import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import type { ActivityItem } from "@proofmark/shared";

@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaService) {}

  async list(limit: number): Promise<ActivityItem[]> {
    const take = Math.max(1, Math.min(50, limit || 10));

    const [verdicts, guards] = await Promise.all([
      this.prisma.verdict.findMany({ orderBy: { checkedAt: "desc" }, take, include: { contract: true } as any }),
      this.prisma.guardInspection.findMany({ orderBy: { createdAt: "desc" }, take }),
    ]);

    const items: ActivityItem[] = [];
    for (const v of verdicts) {
      const c: any = (v as any).contract;
      items.push({
        type: "check",
        at: v.checkedAt.toISOString(),
        network: v.network as any,
        contractId: v.contractId,
        displayName: c?.displayName ?? null,
        level: v.level as any,
      });
    }
    for (const g of guards) {
      const contracts = Array.isArray(g.contracts) ? (g.contracts as any[]) : [];
      items.push({
        type: "guard",
        at: g.createdAt.toISOString(),
        network: g.network as any,
        decision: g.decision as any,
        contractCount: contracts.length,
        txHash: g.txHash ?? null,
      });
    }

    items.sort((a, b) => (a.at < b.at ? 1 : -1));
    return items.slice(0, take);
  }
}
