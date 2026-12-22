import { describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { StatsService } from "./stats.service";

const NOW = new Date("2026-12-22T12:00:00Z");

function setup(levels: string[], counts: [number, number]) {
  const findMany = vi.fn().mockResolvedValue(levels.map((level) => ({ level })));
  const count = vi.fn().mockResolvedValueOnce(counts[0]).mockResolvedValueOnce(counts[1]);
  const prisma = { verdict: { findMany }, guardInspection: { count } } as unknown as PrismaService;
  return { service: new StatsService(prisma), findMany, count };
}

describe("StatsService", () => {
  it("counts only MATCHED and ATTESTED as proof", async () => {
    const { service } = setup(["MATCHED", "ATTESTED", "NONE", "MISMATCH"], [5, 2]);
    expect(await service.get(NOW)).toEqual({ codesChecked: 4, codesWithProof: 2, guardChecks24h: 5, guardFlagged24h: 2 });
  });

  it("asks for one row per code, newest first, without built-in tokens", async () => {
    const { service, findMany } = setup([], [0, 0]);
    await service.get(NOW);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { network: "testnet", level: { not: "BUILT_IN" } },
        orderBy: [{ wasmHash: "asc" }, { checkedAt: "desc" }],
        distinct: ["wasmHash"],
      }),
    );
  });

  it("looks back exactly 24 hours", async () => {
    const { service, count } = setup([], [0, 0]);
    await service.get(NOW);
    expect(count.mock.calls[0][0].where.createdAt.gte).toEqual(new Date("2026-12-21T12:00:00Z"));
  });
});
