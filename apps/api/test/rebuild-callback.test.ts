import { RebuildCallbackRequest } from "@proofmark/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { postRebuildCallback } from "../../../scripts/rebuild-callback";
import { assertCallbackSignature } from "../src/common/callback-signature";

const SECRET = "test-callback-secret";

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
    body: Buffer.from(String(init.body)),
    signature: new Headers(init.headers).get("x-proofmark-signature") ?? undefined,
  };
}

describe("the signed rebuild callback", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is accepted when the rebuild script signed it with our secret", async () => {
    const { body, signature } = await sentBy(SECRET);
    expect(() => assertCallbackSignature(body, signature, SECRET)).not.toThrow();
    expect(RebuildCallbackRequest.parse(JSON.parse(body.toString()))).toMatchObject({ checkId: "chk_1", status: "PASSED" });
  });

  it("is refused when someone else signed it, changed it or left the signature out", async () => {
    const ours = await sentBy(SECRET);
    const theirs = await sentBy("another-secret");
    const refused = expect.objectContaining({ status: 401, code: "UNAUTHORIZED" });
    expect(() => assertCallbackSignature(theirs.body, theirs.signature, SECRET)).toThrowError(refused);
    expect(() => assertCallbackSignature(Buffer.from(ours.body.toString().replace("PASSED", "FAILED")), ours.signature, SECRET)).toThrowError(refused);
    expect(() => assertCallbackSignature(ours.body, undefined, SECRET)).toThrowError(refused);
  });
});
