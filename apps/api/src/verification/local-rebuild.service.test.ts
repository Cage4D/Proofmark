import type { RebuildCallbackRequest } from "@proofmark/shared";
import { describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { LocalRebuildService } from "./local-rebuild.service";
import { RebuildDispatcherService } from "./rebuild-dispatcher.service";
import type { VerificationService } from "./verification.service";

const settings = vi.hoisted(() => ({ LOCAL_REBUILDS: false, GITHUB_TOKEN: undefined as string | undefined }));
vi.mock("../config", () => ({ env: () => settings }));

const WASM = "a".repeat(64);
const passed: RebuildCallbackRequest = { checkId: "chk_1", status: "PASSED", originalHash: WASM, rebuiltHash: WASM };

function setUp(check: { id: string; network: string; wasmHash: string } | null) {
  const prisma = { checkRun: { findFirst: vi.fn().mockResolvedValue(check), update: vi.fn() } };
  const verification = { handleRebuildCallback: vi.fn().mockResolvedValue({ ok: true }) };
  const service = new LocalRebuildService(prisma as unknown as PrismaService, verification as unknown as VerificationService);
  const rebuild = vi.spyOn(service as unknown as { rebuild: () => Promise<RebuildCallbackRequest> }, "rebuild");
  return { prisma, verification, service, rebuild };
}

describe("rebuilds on this machine", () => {
  const check = { id: "chk_1", network: "testnet", wasmHash: WASM };

  it("runs the oldest waiting rebuild and applies its result", async () => {
    const { prisma, verification, service, rebuild } = setUp(check);
    rebuild.mockResolvedValue(passed);
    await service.tick();
    expect(prisma.checkRun.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "RUNNING" }) }));
    expect(rebuild).toHaveBeenCalledWith("chk_1", "testnet", WASM);
    expect(verification.handleRebuildCallback).toHaveBeenCalledWith(passed);
  });

  it("does nothing when no rebuild is waiting", async () => {
    const { service, rebuild } = setUp(null);
    await service.tick();
    expect(rebuild).not.toHaveBeenCalled();
  });

  it("runs one at a time", async () => {
    const { service, rebuild } = setUp(check);
    let finish = (_: RebuildCallbackRequest) => {};
    rebuild.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const first = service.tick();
    await service.tick();
    await vi.waitFor(() => expect(rebuild).toHaveBeenCalledTimes(1));
    finish(passed);
    await first;
    expect(rebuild).toHaveBeenCalledTimes(1);
  });
});

it("says so when a copy has no way to rebuild, instead of leaving the check waiting", async () => {
  const update = vi.fn();
  const dispatcher = new RebuildDispatcherService({ checkRun: { update } } as unknown as PrismaService);
  await dispatcher.dispatch("chk_1", "testnet", WASM, null);
  expect(update).toHaveBeenCalledWith(
    expect.objectContaining({ data: expect.objectContaining({ status: "ERROR", summary: expect.stringContaining("Start Docker") }) }),
  );
});
