import { Injectable } from "@nestjs/common";
import type { ActivityItem, Decision, Level, Network } from "@proofmark/shared";
import { PrismaService } from "../prisma/prisma.service";

const MIN_ACTIVITY_LIMIT = 1;
const MAX_ACTIVITY_LIMIT = 50;
const DEFAULT_ACTIVITY_LIMIT = 10;

@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaService) {}

  async list(limit: number): Promise<ActivityItem[]> {
    const take = Math.max(MIN_ACTIVITY_LIMIT, Math.min(MAX_ACTIVITY_LIMIT, limit || DEFAULT_ACTIVITY_LIMIT));

    const [verdicts, guards] = await Promise.all([
      this.prisma.verdict.findMany({ orderBy: { checkedAt: "desc" }, take, include: { contract: true } }),
      this.prisma.guardInspection.findMany({ orderBy: { createdAt: "desc" }, take }),
    ]);

    const items: ActivityItem[] = [];
    for (const verdict of verdicts) {
      items.push({
        type: "check",
        at: verdict.checkedAt.toISOString(),
        network: verdict.network as Network,
        contractId: verdict.contractId,
        displayName: verdict.contract?.displayName ?? null,
        level: verdict.level as Level,
      });
    }
    for (const guard of guards) {
      const contracts = Array.isArray(guard.contracts) ? guard.contracts : [];
      items.push({
        type: "guard",
        at: guard.createdAt.toISOString(),
        network: guard.network as Network,
        decision: guard.decision as Decision,
        contractCount: contracts.length,
        txHash: guard.txHash ?? null,
      });
    }

    items.sort((a, b) => (a.at < b.at ? 1 : -1));
    return items.slice(0, take);
  }
}
