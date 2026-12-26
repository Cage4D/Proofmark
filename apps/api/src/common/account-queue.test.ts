import { describe, expect, it } from "vitest";
import { inAccountOrder } from "./account-queue";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("inAccountOrder", () => {
  it("runs tasks for one account one at a time, in order", async () => {
    const log: string[] = [];
    const task = (name: string, ms: number) => async () => {
      log.push(`${name} starts`);
      await wait(ms);
      log.push(`${name} ends`);
      return name;
    };
    const results = await Promise.all([inAccountOrder("G1", task("a", 15)), inAccountOrder("G1", task("b", 1))]);
    expect(results).toEqual(["a", "b"]);
    expect(log).toEqual(["a starts", "a ends", "b starts", "b ends"]);
  });

  it("doesn't make different accounts wait for each other", async () => {
    const log: string[] = [];
    await Promise.all([
      inAccountOrder("G1", async () => { await wait(15); log.push("G1"); }),
      inAccountOrder("G2", async () => { log.push("G2"); }),
    ]);
    expect(log).toEqual(["G2", "G1"]);
  });

  it("carries on after a task fails", async () => {
    const failed = inAccountOrder("G1", async () => { throw new Error("refused"); });
    const next = inAccountOrder("G1", async () => "sent");
    await expect(failed).rejects.toThrow("refused");
    await expect(next).resolves.toBe("sent");
  });
});
