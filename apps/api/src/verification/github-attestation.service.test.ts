import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { verifyAttestationSignature } from "./attestation-signature";
import { GithubAttestationService } from "./github-attestation.service";

vi.mock("./attestation-signature", () => ({ verifyAttestationSignature: vi.fn() }));

const WASM_HASH = "e866b14224b24cfe0e39aaee0c8663d01160eeec4d12143057e6d77763e384f6";
const COMMIT_SHA = "5216fb47ab590c01f368447c728067e16be55ffc";

function makeBundle(statement: Record<string, unknown>) {
  return {
    dsseEnvelope: {
      payload: Buffer.from(JSON.stringify({ predicateType: "https://slsa.dev/provenance/v1", ...statement }), "utf8").toString("base64"),
    },
  };
}

describe("GithubAttestationService", () => {
  const service = new GithubAttestationService();

  beforeEach(() => {
    vi.mocked(verifyAttestationSignature).mockResolvedValue({ status: "ok", signer: null });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("returns NOT_APPLICABLE when sourceRepo is missing or non-GitHub", async () => {
    expect((await service.verify(null, WASM_HASH)).status).toBe("NOT_APPLICABLE");
    expect((await service.verify("gitlab:owner/repo", WASM_HASH)).status).toBe("NOT_APPLICABLE");
  });

  it("returns FAILED on 404 or empty attestation list", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ status: 404, ok: false }));
    const notFound = await service.verify("github:Cage4D/Proofmark", WASM_HASH);
    expect(notFound.status).toBe("FAILED");
    expect(notFound.details.reason).toBe("not_found");

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ status: 200, ok: true, json: async () => ({ attestations: [] }) }));
    const empty = await service.verify("github:Cage4D/Proofmark", WASM_HASH);
    expect(empty.status).toBe("FAILED");
    expect(empty.details.reason).toBe("not_found");
  });

  it("returns ERROR on 403 rate limit", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ status: 403, ok: false }));
    const res = await service.verify("github:Cage4D/Proofmark", WASM_HASH);
    expect(res.status).toBe("ERROR");
    expect(res.details.reason).toBe("rate_limited");
  });

  it("returns FAILED with digest_mismatch when subject hash differs", async () => {
    const bundle = makeBundle({
      subject: [{ digest: { sha256: "0".repeat(64) } }],
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ status: 200, ok: true, json: async () => ({ attestations: [{ bundle }] }) }),
    );

    const res = await service.verify("github:Cage4D/Proofmark", WASM_HASH);
    expect(res.status).toBe("FAILED");
    expect(res.details.reason).toBe("digest_mismatch");
  });

  it("returns FAILED with repo_mismatch when dependency URI points to another repo", async () => {
    const bundle = makeBundle({
      subject: [{ digest: { sha256: WASM_HASH } }],
      predicate: {
        buildDefinition: {
          resolvedDependencies: [{ uri: "git+https://github.com/other/repo@refs/heads/main", digest: { gitCommit: COMMIT_SHA } }],
        },
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ status: 200, ok: true, json: async () => ({ attestations: [{ bundle }] }) }),
    );

    const res = await service.verify("github:Cage4D/Proofmark", WASM_HASH);
    expect(res.status).toBe("FAILED");
    expect(res.details.reason).toBe("repo_mismatch");
  });

  it("returns PASSED and extracts digest.gitCommit for a valid GitHub provenance record", async () => {
    const workflow = "https://github.com/Cage4D/Proofmark/.github/workflows/release-orbit-vault.yml@refs/heads/main";
    const bundle = makeBundle({
      subject: [{ digest: { sha256: WASM_HASH } }],
      predicate: {
        buildDefinition: {
          resolvedDependencies: [
            { uri: "git+https://github.com/Cage4D/Proofmark@refs/heads/main", digest: { gitCommit: COMMIT_SHA } },
          ],
        },
        runDetails: { builder: { id: workflow } },
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ status: 200, ok: true, json: async () => ({ attestations: [{ bundle }] }) }),
    );

    const res = await service.verify("github:Cage4D/Proofmark", WASM_HASH);
    expect(res.status).toBe("PASSED");
    expect(res.details.gitCommit).toBe(COMMIT_SHA);
    expect(res.details.signerWorkflow).toBe(workflow);
    expect(res.summary).toContain("5216fb4");
  });

  function serve(...statements: Record<string, unknown>[]) {
    const attestations = statements.map((statement) => ({ bundle: makeBundle(statement) }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ status: 200, ok: true, json: async () => ({ attestations }) }));
  }
  const record = (uri: string, digests = [WASM_HASH]) => ({
    subject: digests.map((sha256) => ({ digest: { sha256 } })),
    predicate: { buildDefinition: { resolvedDependencies: [{ uri, digest: { gitCommit: COMMIT_SHA } }] } },
  });
  const OURS = "git+https://github.com/Cage4D/Proofmark@refs/heads/main";

  it("finds this code when one record covers several files", async () => {
    serve(record(OURS, ["0".repeat(64), WASM_HASH]));
    expect((await service.verify("github:Cage4D/Proofmark", WASM_HASH)).status).toBe("PASSED");
  });

  it("accepts a good record that comes after a bad one", async () => {
    serve(record("git+https://github.com/other/repo@refs/heads/main"), record(OURS));
    expect((await service.verify("github:Cage4D/Proofmark", WASM_HASH)).status).toBe("PASSED");
  });

  it("rejects a repo whose name only starts the same", async () => {
    serve(record("git+https://github.com/Cage4D/Proofmark-evil@refs/heads/main"));
    expect((await service.verify("github:Cage4D/Proofmark", WASM_HASH)).details.reason).toBe("repo_mismatch");
  });

  it("ignores records that aren't build provenance", async () => {
    serve({ ...record(OURS), predicateType: "https://example.com/other" });
    expect((await service.verify("github:Cage4D/Proofmark", WASM_HASH)).status).toBe("FAILED");
  });

  it("fails a bad signature, but not when Sigstore can't be reached", async () => {
    serve(record(OURS));
    vi.mocked(verifyAttestationSignature).mockResolvedValueOnce({ status: "bad", reason: "tampered" });
    expect((await service.verify("github:Cage4D/Proofmark", WASM_HASH)).details.reason).toBe("bad_signature");
    vi.mocked(verifyAttestationSignature).mockResolvedValueOnce({ status: "unavailable", reason: "offline" });
    expect((await service.verify("github:Cage4D/Proofmark", WASM_HASH)).status).toBe("ERROR");
  });
});
