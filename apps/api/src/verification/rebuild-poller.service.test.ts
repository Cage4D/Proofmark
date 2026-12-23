import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { RebuildPollerService } from "./rebuild-poller.service";
import type { RebuildDispatcherService } from "./rebuild-dispatcher.service";
import type { VerificationService } from "./verification.service";

const WASM = "e".repeat(64);

function buildZip(name: string, content: string): Buffer {
  const data = Buffer.from(content, "utf8");
  const nameBuf = Buffer.from(name, "utf8");
  const local = Buffer.alloc(30 + nameBuf.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0, 6);
  local.writeUInt16LE(0, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  nameBuf.copy(local, 30);
  return Buffer.concat([local, data]);
}

describe("RebuildPollerService", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("applies a completed workflow artifact to a queued check", async () => {
    const prisma = {
      checkRun: {
        findMany: vi.fn().mockResolvedValue([
          { id: "chk_1", method: "SEP58_REBUILD", status: "QUEUED", wasmHash: WASM },
        ]),
        findUnique: vi.fn().mockResolvedValue({ id: "chk_1", status: "QUEUED", wasmHash: WASM }),
        update: vi.fn().mockResolvedValue({}),
      },
    } as unknown as PrismaService;
    const verification = {
      handleRebuildCallback: vi.fn().mockResolvedValue({ ok: true }),
      handleRebuildError: vi.fn().mockResolvedValue({ ok: true }),
    } as unknown as VerificationService;
    const dispatcher = {} as RebuildDispatcherService;

    const zip = buildZip("result.json", JSON.stringify({ status: "PASSED", originalHash: WASM, rebuiltHash: WASM, image: "img", sourceSha256: "a".repeat(64), sourceUri: "https://example.com/src.tgz" }));
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("/workflows/rebuild.yml/runs")) {
        return new Response(JSON.stringify({ workflow_runs: [{ id: 42, status: "completed", conclusion: "success", event: "workflow_dispatch", html_url: "https://github.com/run/42" }] }), { status: 200 });
      }
      if (url.includes("/runs/42/artifacts")) {
        return new Response(JSON.stringify({ artifacts: [{ id: 7, name: "rebuild-result", expired: false, archive_download_url: "https://api.github.com/artifact/7" }] }), { status: 200 });
      }
      if (url === "https://api.github.com/artifact/7") {
        return new Response(new Uint8Array(zip), { status: 200 });
      }
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);
    process.env.GITHUB_TOKEN = "t";
    process.env.REBUILD_REPO = "Cage4D/Proofmark";
    delete process.env.REBUILD_CALLBACK_URL;

    const poller = new RebuildPollerService(prisma, verification, dispatcher);
    await poller.tick();

    expect(verification.handleRebuildCallback).toHaveBeenCalledWith(
      expect.objectContaining({ checkId: "chk_1", status: "PASSED", originalHash: WASM, rebuiltHash: WASM }),
      null,
      { trusted: true },
    );
  });

  it("does nothing when no checks are queued", async () => {
    const prisma = { checkRun: { findMany: vi.fn().mockResolvedValue([]) } } as unknown as PrismaService;
    const verification = { handleRebuildCallback: vi.fn(), handleRebuildError: vi.fn() } as unknown as VerificationService;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await new RebuildPollerService(prisma, verification, {} as RebuildDispatcherService).tick();

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
