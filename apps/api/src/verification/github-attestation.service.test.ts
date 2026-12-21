import { afterEach, describe, expect, it, vi } from "vitest";
import { GithubAttestationService } from "./github-attestation.service";

const WASM_HASH = "e866b14224b24cfe0e39aaee0c8663d01160eeec4d12143057e6d77763e384f6";
const COMMIT_SHA = "5216fb47ab590c01f368447c728067e16be55ffc";

function makeBundle(statement: Record<string, unknown>) {
  return {
    dsseEnvelope: {
      payload: Buffer.from(JSON.stringify(statement), "utf8").toString("base64"),
    },
  };
}

describe("GithubAttestationService", () => {
  const service = new GithubAttestationService();

  afterEach(() => {
    vi.restoreAllMocks();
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
});
