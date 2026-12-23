import { deflateRawSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { RebuildPollerService } from "./rebuild-poller.service";
import type { RebuildDispatcherService } from "./rebuild-dispatcher.service";
import type { VerificationService } from "./verification.service";

const WASM_A = "a".repeat(64);
const WASM_B = "b".repeat(64);
const REBUILT_WRONG = "c".repeat(64);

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

/** Same zip shape GitHub's uploader produces: deflate + data descriptor, sizes 0 in the local header. */
function buildStreamedZip(name: string, content: string): Buffer {
  const raw = Buffer.from(content, "utf8");
  const data = deflateRawSync(raw);
  const nameBuf = Buffer.from(name, "utf8");
  const header = Buffer.alloc(30 + nameBuf.length);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(0x0808, 6); // bit 3 = data descriptor
  header.writeUInt16LE(8, 8); // deflate
  header.writeUInt32LE(0, 18);
  header.writeUInt32LE(0, 22);
  header.writeUInt16LE(nameBuf.length, 26);
  nameBuf.copy(header, 30);
  const descriptor = Buffer.alloc(16);
  descriptor.writeUInt32LE(0x08074b50, 0);
  descriptor.writeUInt32LE(data.length, 4);
  descriptor.writeUInt32LE(raw.length, 8);
  const cd = Buffer.alloc(46 + nameBuf.length);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt16LE(20, 4);
  cd.writeUInt16LE(20, 6);
  cd.writeUInt16LE(0x0808, 8);
  cd.writeUInt16LE(8, 10);
  cd.writeUInt32LE(data.length, 20);
  cd.writeUInt32LE(raw.length, 24);
  cd.writeUInt16LE(nameBuf.length, 28);
  cd.writeUInt32LE(0, 42);
  nameBuf.copy(cd, 46);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(header.length + data.length + descriptor.length, 16);
  return Buffer.concat([header, data, descriptor, cd, eocd]);
}

type Run = { id: number; title: string; result: Record<string, unknown> };

function stubGitHub(runs: Run[]) {
  const byId = new Map(runs.map((r) => [r.id, r]));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.includes("/workflows/rebuild.yml/runs")) {
        return new Response(
          JSON.stringify({
            workflow_runs: runs.map((r) => ({
              id: r.id,
              display_title: r.title,
              status: "completed",
              conclusion: "success",
              event: "workflow_dispatch",
              html_url: `https://github.com/run/${r.id}`,
            })),
          }),
          { status: 200 },
        );
      }
      const artifacts = /\/runs\/(\d+)\/artifacts/.exec(url);
      if (artifacts) {
        const run = byId.get(Number(artifacts[1]));
        return new Response(
          JSON.stringify({
            artifacts: run
              ? [{ id: run.id, name: "rebuild-result", expired: false, archive_download_url: `https://api.github.com/artifact/${run.id}` }]
              : [],
          }),
          { status: 200 },
        );
      }
      const artifact = /\/artifact\/(\d+)$/.exec(url);
      if (artifact) {
        const run = byId.get(Number(artifact[1]));
        if (!run) return new Response(null, { status: 404 });
        return new Response(new Uint8Array(buildStreamedZip("result.json", JSON.stringify(run.result))), { status: 200 });
      }
      return new Response(null, { status: 404 });
    }),
  );
}

function makeService(checks: Array<{ id: string; wasmHash: string }>) {
  const prisma = {
    checkRun: {
      findMany: vi.fn().mockResolvedValue(
        checks.map((c) => ({ id: c.id, method: "SEP58_REBUILD", status: "QUEUED", wasmHash: c.wasmHash })),
      ),
    },
  } as unknown as PrismaService;
  const verification = {
    handleRebuildCallback: vi.fn().mockResolvedValue({ ok: true }),
    handleRebuildError: vi.fn().mockResolvedValue({ ok: true }),
  } as unknown as VerificationService;
  const poller = new RebuildPollerService(prisma, verification, {} as RebuildDispatcherService);
  return { poller, verification };
}

describe("RebuildPollerService", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("applies each run only to the check and wasm it names", async () => {
    process.env.GITHUB_TOKEN = "t";
    process.env.REBUILD_REPO = "Cage4D/Proofmark";
    delete process.env.REBUILD_CALLBACK_URL;

    stubGitHub([
      // Newest run is a PASSED rebuild for the other contract (WASM_B).
      {
        id: 2,
        title: `SEP-58 rebuild check=chk_b wasm=${WASM_B}`,
        result: { checkId: "chk_b", wasmHash: WASM_B, status: "PASSED", originalHash: WASM_B, rebuiltHash: WASM_B },
      },
      {
        id: 1,
        title: `SEP-58 rebuild check=chk_a wasm=${WASM_A}`,
        result: { checkId: "chk_a", wasmHash: WASM_A, status: "FAILED", originalHash: WASM_A, rebuiltHash: REBUILT_WRONG },
      },
    ]);

    const { poller, verification } = makeService([
      { id: "chk_a", wasmHash: WASM_A },
      { id: "chk_b", wasmHash: WASM_B },
    ]);
    await poller.tick();

    expect(verification.handleRebuildCallback).toHaveBeenCalledTimes(2);
    expect(verification.handleRebuildCallback).toHaveBeenCalledWith(
      expect.objectContaining({ checkId: "chk_a", status: "FAILED", originalHash: WASM_A, rebuiltHash: REBUILT_WRONG }),
      null,
      { trusted: true },
    );
    expect(verification.handleRebuildCallback).toHaveBeenCalledWith(
      expect.objectContaining({ checkId: "chk_b", status: "PASSED", originalHash: WASM_B, rebuiltHash: WASM_B }),
      null,
      { trusted: true },
    );
  });

  it("rejects a result whose originalHash is a different contract's wasm", async () => {
    process.env.GITHUB_TOKEN = "t";
    process.env.REBUILD_REPO = "Cage4D/Proofmark";
    delete process.env.REBUILD_CALLBACK_URL;

    stubGitHub([
      {
        id: 3,
        // Title and checkId claim chk_a, but the hash it rebuilt is B's.
        title: `SEP-58 rebuild check=chk_a wasm=${WASM_A}`,
        result: { checkId: "chk_a", wasmHash: WASM_A, status: "PASSED", originalHash: WASM_B, rebuiltHash: WASM_B },
      },
    ]);

    const { poller, verification } = makeService([{ id: "chk_a", wasmHash: WASM_A }]);
    await poller.tick();

    expect(verification.handleRebuildCallback).not.toHaveBeenCalled();
    expect(verification.handleRebuildError).not.toHaveBeenCalled();
  });

  it("ignores the newest run for another check instead of applying it", async () => {
    process.env.GITHUB_TOKEN = "t";
    process.env.REBUILD_REPO = "Cage4D/Proofmark";
    delete process.env.REBUILD_CALLBACK_URL;

    stubGitHub([
      {
        id: 5,
        title: `SEP-58 rebuild check=chk_b wasm=${WASM_B}`,
        result: { checkId: "chk_b", wasmHash: WASM_B, status: "PASSED", originalHash: WASM_B, rebuiltHash: WASM_B },
      },
    ]);

    const { poller, verification } = makeService([{ id: "chk_a", wasmHash: WASM_A }]);
    await poller.tick();

    expect(verification.handleRebuildCallback).not.toHaveBeenCalled();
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
