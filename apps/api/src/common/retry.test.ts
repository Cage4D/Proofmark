import { expect, it, vi } from "vitest";
import { retry } from "./retry";

it("tries again until it works", async () => {
  const run = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue("ok");
  await expect(retry(run, { waitMs: 0 })).resolves.toBe("ok");
  expect(run).toHaveBeenCalledTimes(2);
});

it("gives up with the last error", async () => {
  const run = vi.fn().mockRejectedValue(new Error("offline"));
  await expect(retry(run, { tries: 2, waitMs: 0 })).rejects.toThrow("offline");
  expect(run).toHaveBeenCalledTimes(2);
});
