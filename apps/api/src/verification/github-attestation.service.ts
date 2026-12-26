import { Injectable } from "@nestjs/common";
import { errorMessage } from "../common/error-utils";
import { env } from "../config";
import { verifyAttestationSignature } from "./attestation-signature";

const GITHUB_API_BASE = "https://api.github.com";
const SLSA_PROVENANCE = "https://slsa.dev/provenance/v1";
const MAX_RECORDS = 10;
const GITHUB_REPO_PATTERN = /^github:([^/]+)\/([^/]+)$/;
const SHORT_COMMIT_LENGTH = 7;
const USER_AGENT = "proofmark";

export type AttestationResult = {
  status: "PASSED" | "FAILED" | "NOT_APPLICABLE" | "ERROR";
  summary: string;
  details: Record<string, unknown>;
};

type AttestationBundle = {
  dsseEnvelope?: {
    payload?: string;
  };
};

type InTotoStatement = {
  predicateType?: string;
  subject?: Array<{
    digest?: {
      sha256?: string;
    };
  }>;
  predicate?: {
    buildDefinition?: {
      resolvedDependencies?: Array<{
        uri?: string;
        digest?: {
          gitCommit?: string;
        };
      }>;
      externalParameters?: {
        workflow?: {
          path?: string;
        };
      };
    };
    runDetails?: {
      builder?: {
        id?: string;
      };
    };
  };
};

@Injectable()
export class GithubAttestationService {
  async verify(sourceRepo: string | null, wasmHash: string): Promise<AttestationResult> {
    if (!sourceRepo) {
      return {
        status: "NOT_APPLICABLE",
        summary: "No source repository was declared in this contract's metadata.",
        details: {},
      };
    }

    const match = GITHUB_REPO_PATTERN.exec(sourceRepo.trim());
    if (!match) {
      return {
        status: "NOT_APPLICABLE",
        summary: "Source repository is not a GitHub repository.",
        details: { sourceRepo },
      };
    }

    const [, owner, repo] = match;
    try {
      const response = await fetchRecords(owner, repo, wasmHash);
      if (response.status === 404) {
        return {
          status: "FAILED",
          summary: `No GitHub build record found for ${sourceRepo}.`,
          details: { sourceRepo, reason: "not_found" },
        };
      }
      if (response.status === 403) {
        return {
          status: "ERROR",
          summary: "GitHub is rate-limiting us. We'll retry.",
          details: { sourceRepo, reason: "rate_limited" },
        };
      }
      if (!response.ok) {
        return {
          status: "ERROR",
          summary: "Could not read GitHub build records.",
          details: { sourceRepo, httpStatus: response.status },
        };
      }

      const json = (await response.json()) as { attestations?: Array<{ bundle?: AttestationBundle }> };
      const attestations = json.attestations ?? [];
      if (attestations.length === 0) {
        return {
          status: "FAILED",
          summary: `No GitHub build record found for ${sourceRepo}.`,
          details: { sourceRepo, reason: "not_found" },
        };
      }

      // A repo can hold several records for one build. One good record is enough; if none is
      // good, report the first problem found.
      let problem: AttestationResult | null = null;
      for (const { bundle } of attestations.slice(0, MAX_RECORDS)) {
        const result = await checkRecord(bundle, { owner, repo, sourceRepo, wasmHash });
        if (result?.status === "PASSED") return result;
        problem ??= result;
      }
      return (
        problem ?? {
          status: "FAILED",
          summary: `No usable GitHub build record found for ${sourceRepo}.`,
          details: { sourceRepo, reason: "unusable_record" },
        }
      );
    } catch (error) {
      return {
        status: "ERROR",
        summary: "Could not verify the GitHub build record.",
        details: { sourceRepo, error: errorMessage(error) },
      };
    }
  }
}

async function fetchRecords(owner: string, repo: string, wasmHash: string): Promise<Response> {
  const url = `${GITHUB_API_BASE}/repos/${owner}/${repo}/attestations/sha256:${wasmHash}`;
  const headers = { Accept: "application/vnd.github+json", "User-Agent": USER_AGENT };
  const token = env().GITHUB_TOKEN;
  if (!token) return fetch(url, { headers });
  const response = await fetch(url, { headers: { ...headers, Authorization: `Bearer ${token}` } });
  // These records are public. An expired token shouldn't stop us from reading them.
  return response.status === 401 ? fetch(url, { headers }) : response;
}

/** Null means the record is about something else (another kind of statement) and can be skipped. */
async function checkRecord(
  bundle: AttestationBundle | undefined,
  { owner, repo, sourceRepo, wasmHash }: { owner: string; repo: string; sourceRepo: string; wasmHash: string },
): Promise<AttestationResult | null> {
  const payload = bundle?.dsseEnvelope?.payload;
  if (!payload) return null;
  const statement = JSON.parse(Buffer.from(payload, "base64").toString("utf8")) as InTotoStatement;
  if (statement.predicateType !== SLSA_PROVENANCE) return null;

  const failed = (reason: string, summary: string, extra: Record<string, unknown> = {}): AttestationResult => ({
    status: "FAILED",
    summary,
    details: { sourceRepo, reason, ...extra },
  });

  // One record can cover every file a build produced, so look at all of them.
  const digests = (statement.subject ?? []).map((s) => s.digest?.sha256);
  if (!digests.includes(wasmHash)) {
    return failed("digest_mismatch", "The GitHub build record does not match this code hash.", {
      subjectDigest: digests[0] ?? null,
    });
  }

  const definition = statement.predicate?.buildDefinition;
  const dependency = definition?.resolvedDependencies?.[0];
  const depUri = dependency?.uri ?? null;
  if (repoFromUri(depUri) !== `${owner}/${repo}`.toLowerCase()) {
    return failed("repo_mismatch", "The GitHub build record points to a different repository.", { depUri });
  }

  const signature = await verifyAttestationSignature(bundle, owner, repo);
  if (signature.status === "unavailable") {
    return {
      status: "ERROR",
      summary: "We couldn't reach Sigstore to check the record's signature. Try again in a minute.",
      details: { sourceRepo, reason: "signature_unavailable", error: signature.reason },
    };
  }
  if (signature.status === "bad") {
    return failed("bad_signature", "The GitHub build record signature could not be verified.", { error: signature.reason });
  }

  // Provenance records the commit in `digest.gitCommit`; the URI often
  // points at a ref (e.g. `@refs/heads/main`) rather than a SHA.
  const gitCommit = dependency?.digest?.gitCommit ?? extractCommit(depUri);
  const workflow = statement.predicate?.runDetails?.builder?.id ?? definition?.externalParameters?.workflow?.path ?? null;
  return {
    status: "PASSED",
    summary: `GitHub signed a record that this exact code was built from ${sourceRepo}${
      gitCommit ? ` at ${gitCommit.slice(0, SHORT_COMMIT_LENGTH)}` : ""
    }.`,
    details: {
      sourceRepo,
      gitCommit,
      workflow,
      signerWorkflow: signature.signer ?? workflow,
      depUri,
      signatureVerified: true,
    },
  };
}

/** "git+https://github.com/Owner/Repo@refs/heads/main" becomes "owner/repo". */
function repoFromUri(uri: string | null): string | null {
  const match = /^(?:git\+)?https:\/\/github\.com\/([^/@]+\/[^/@]+?)(?:\.git)?(?:@.*)?$/i.exec(uri ?? "");
  return match?.[1].toLowerCase() ?? null;
}

function extractCommit(uri: string | null): string | null {
  return /@([0-9a-f]{40})$/.exec(uri ?? "")?.[1] ?? null;
}
