import { RebuildCallbackRequest } from "@proofmark/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { postRebuildCallback } from "../../../scripts/rebuild-callback";
import type { PrismaService } from "../src/prisma/prisma.service";
import { RebuildDispatcherService } from "../src/verification/rebuild-dispatcher.service";

const SECRET = "test-callback-secret";
vi.mock("../src/config", () => ({ env: () => ({ REBUILD_CALLBACK_SECRET: "test-callback-secret" }) }));

/** What the rebuild script really sends, as the API receives it. */
async function sentBy(secret: string) {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  await postRebuildCallback("https://api.example/v1/internal/rebuild-callback", secret, {
    checkId: "chk_1",
    status: "PASSED",
    originalHash: "a".repeat(64),
    rebuiltHash: "a".repeat(64),
    image: "docker.io/stellar/stellar-cli:30.1.0",
    sourceSha256: "b".repeat(64),
    sourceUri: "https://github.com/o/r/releases/download/v1/source.tar.gz",
    runUrl: "https://github.com/o/r/actions/runs/1",
    log: "ok",
  });
  const init = fetchMock.mock.calls[0][1];
  return {
    payload: RebuildCallbackRequest.parse(JSON.parse(String(init.body))),
    signature: new Headers(init.headers).get("x-proofmark-signature"),
  };
}

describe("the signed rebuild callback", () => {
  const dispatcher = new RebuildDispatcherService({} as PrismaService);
  afterEach(() => vi.unstubAllGlobals());

  it("is accepted when the rebuild script signed it with our secret", async () => {
    const { payload, signature } = await sentBy(SECRET);
    expect(() => dispatcher.verifyCallbackSignature(payload, signature)).not.toThrow();
  });

  it("is refused when someone else signed it, changed it or left the signature out", async () => {
    const ours = await sentBy(SECRET);
    const theirs = await sentBy("another-secret");
    const refused = expect.objectContaining({ status: 401, code: "UNAUTHORIZED" });
    expect(() => dispatcher.verifyCallbackSignature(theirs.payload, theirs.signature)).toThrowError(refused);
    expect(() => dispatcher.verifyCallbackSignature({ ...ours.payload, status: "FAILED" }, ours.signature)).toThrowError(refused);
    expect(() => dispatcher.verifyCallbackSignature(ours.payload, null)).toThrowError(refused);
  });
});
