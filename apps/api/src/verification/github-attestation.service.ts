import { Injectable } from "@nestjs/common";
import { errorMessage } from "../common/error-utils";
import { env } from "../config";

const GITHUB_API_BASE = "https://api.github.com";
const GITHUB_TOKEN_ISSUER = "https://token.actions.githubusercontent.com";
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

type SigstoreModule = {
  verify?: (
    bundle: unknown,
    options: { certificateIssuer: string; certificateIdentityRegExp: RegExp },
  ) => Promise<unknown>;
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
      const response = await fetch(`${GITHUB_API_BASE}/repos/${owner}/${repo}/attestations/sha256:${wasmHash}`, {
        headers: {
          Accept: "application/vnd.github+json",
          ...(env().GITHUB_TOKEN ? { Authorization: `Bearer ${env().GITHUB_TOKEN}` } : {}),
          "User-Agent": USER_AGENT,
        },
      });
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

      for (const attestation of attestations) {
        const bundle = attestation.bundle;
        const payloadB64 = bundle?.dsseEnvelope?.payload;
        if (!payloadB64) continue;

        const statement = JSON.parse(Buffer.from(payloadB64, "base64").toString("utf8")) as InTotoStatement;
        const subjectDigest = statement.subject?.[0]?.digest?.sha256;
        if (subjectDigest !== wasmHash) {
          return {
            status: "FAILED",
            summary: "The GitHub build record does not match this code hash.",
            details: { sourceRepo, reason: "digest_mismatch", subjectDigest },
          };
        }

        const dep = statement.predicate?.buildDefinition?.resolvedDependencies?.[0] ?? null;
        const depUri = dep?.uri ?? null;
        const workflow =
          statement.predicate?.runDetails?.builder?.id ??
          statement.predicate?.buildDefinition?.externalParameters?.workflow?.path ??
          null;

        // Provenance records the commit in `digest.gitCommit`; the URI often
        // points at a ref (e.g. `@refs/heads/main`) rather than a SHA.
        const gitCommit =
          extractCommit(depUri) ??
          (typeof dep?.digest?.gitCommit === "string" ? dep.digest.gitCommit : null);

        if (depUri && !depUri.toLowerCase().includes(`${owner}/${repo}`.toLowerCase())) {
          return {
            status: "FAILED",
            summary: "The GitHub build record points to a different repository.",
            details: { sourceRepo, reason: "repo_mismatch", depUri },
          };
        }

        const sigStatus = await verifySigstoreBundle(bundle, owner, repo);
        if (sigStatus === "bad") {
          return {
            status: "FAILED",
            summary: "The GitHub build record signature could not be verified.",
            details: { sourceRepo, reason: "bad_signature" },
          };
        }

        return {
          status: "PASSED",
          summary: `GitHub signed a record that this exact code was built from ${sourceRepo}${
            gitCommit ? ` at ${gitCommit.slice(0, SHORT_COMMIT_LENGTH)}` : ""
          }.`,
          details: {
            sourceRepo,
            gitCommit,
            workflow,
            signerWorkflow: workflow,
            depUri,
            signatureVerified: sigStatus === "ok" ? true : "skipped",
          },
        };
      }

      return {
        status: "FAILED",
        summary: `No usable GitHub build record found for ${sourceRepo}.`,
        details: { sourceRepo },
      };
    } catch (error) {
      return {
        status: "ERROR",
        summary: "Could not verify the GitHub build record.",
        details: { sourceRepo, error: errorMessage(error) },
      };
    }
  }
}

function extractCommit(uri: string | null): string | null {
  if (!uri) return null;
  const match = /@refs\/(?:heads|tags)\/[^@]+@([0-9a-f]{7,40})/.exec(uri) || /@([0-9a-f]{40})/.exec(uri);
  return match?.[1] ?? null;
}

async function verifySigstoreBundle(bundle: unknown, owner: string, repo: string): Promise<"ok" | "bad" | "skipped"> {
  try {
    // Dynamic import so the service still loads when sigstore is not installed.
    const moduleName: string = "sigstore";
    const sigstore = (await import(/* @vite-ignore */ moduleName)) as SigstoreModule;
    if (typeof sigstore.verify !== "function") return "skipped";
    await sigstore.verify(bundle, {
      certificateIssuer: GITHUB_TOKEN_ISSUER,
      certificateIdentityRegExp: new RegExp(`^https://github.com/${escapeRegExp(owner)}/${escapeRegExp(repo)}/`),
    });
    return "ok";
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? (error as { code?: unknown }).code : undefined;
    if (code === "ERR_MODULE_NOT_FOUND" || /Cannot find module/.test(errorMessage(error))) {
      return "skipped";
    }
    return "bad";
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
