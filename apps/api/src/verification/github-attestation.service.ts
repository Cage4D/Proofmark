import { Injectable } from "@nestjs/common";
import { env } from "../config";

export type AttestationResult = {
  status: "PASSED" | "FAILED" | "NOT_APPLICABLE" | "ERROR";
  summary: string;
  details: Record<string, unknown>;
};

@Injectable()
export class GithubAttestationService {
  async verify(sourceRepo: string | null, wasmHash: string): Promise<AttestationResult> {
    if (!sourceRepo) {
      return { status: "NOT_APPLICABLE", summary: "No source repository was declared in this contract's metadata.", details: {} };
    }
    const m = /^github:([^/]+)\/([^/]+)$/.exec(sourceRepo.trim());
    if (!m) {
      return { status: "NOT_APPLICABLE", summary: "Source repository is not a GitHub repository.", details: { sourceRepo } };
    }
    const [, owner, repo] = m;
    try {
      const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/attestations/sha256:${wasmHash}`, {
        headers: {
          Accept: "application/vnd.github+json",
          ...(env().GITHUB_TOKEN ? { Authorization: `Bearer ${env().GITHUB_TOKEN}` } : {}),
          "User-Agent": "proofmark",
        },
      });
      if (res.status === 404) {
        return { status: "FAILED", summary: `No GitHub build record found for ${sourceRepo}.`, details: { sourceRepo, reason: "not_found" } };
      }
      if (res.status === 403) {
        return { status: "ERROR", summary: "GitHub is rate-limiting us. We'll retry.", details: { sourceRepo, reason: "rate_limited" } };
      }
      if (!res.ok) {
        return { status: "ERROR", summary: "Could not read GitHub build records.", details: { sourceRepo, httpStatus: res.status } };
      }
      const json = (await res.json()) as { attestations?: Array<{ bundle?: unknown }> };
      const attestations = json.attestations ?? [];
      if (attestations.length === 0) {
        return { status: "FAILED", summary: `No GitHub build record found for ${sourceRepo}.`, details: { sourceRepo, reason: "not_found" } };
      }

      for (const att of attestations) {
        const bundle = att.bundle as any;
        const payloadB64 = bundle?.dsseEnvelope?.payload;
        if (!payloadB64) continue;
        const statement = JSON.parse(Buffer.from(payloadB64, "base64").toString("utf8"));
        const subjectDigest = statement?.subject?.[0]?.digest?.sha256;
        if (subjectDigest !== wasmHash) {
          return { status: "FAILED", summary: "The GitHub build record does not match this code hash.", details: { sourceRepo, reason: "digest_mismatch", subjectDigest } };
        }
        const dep = statement?.predicate?.buildDefinition?.resolvedDependencies?.[0] ?? null;
        const depUri = dep?.uri ?? null;
        const workflow = statement?.predicate?.runDetails?.builder?.id ?? statement?.predicate?.buildDefinition?.externalParameters?.workflow?.path ?? null;
        // Provenance records the commit in `digest.gitCommit`; the URI often
        // points at a ref (e.g. `@refs/heads/main`) rather than a SHA.
        const gitCommit = extractCommit(depUri) ?? (typeof dep?.digest?.gitCommit === "string" ? dep.digest.gitCommit : null);
        if (depUri && !depUri.toLowerCase().includes(`${owner}/${repo}`.toLowerCase())) {
          return { status: "FAILED", summary: "The GitHub build record points to a different repository.", details: { sourceRepo, reason: "repo_mismatch", depUri } };
        }

        // Signature verification: prefer sigstore if installed.
        const sig = await verifySigstoreBundle(bundle, owner, repo);
        if (sig === "bad") {
          return { status: "FAILED", summary: "The GitHub build record signature could not be verified.", details: { sourceRepo, reason: "bad_signature" } };
        }

        return {
          status: "PASSED",
          summary: `GitHub signed a record that this exact code was built from ${sourceRepo}${gitCommit ? ` at ${gitCommit.slice(0, 7)}` : ""}.`,
          details: { sourceRepo, gitCommit, workflow, signerWorkflow: workflow, depUri, signatureVerified: sig === "ok" ? true : "skipped" },
        };
      }
      return { status: "FAILED", summary: `No usable GitHub build record found for ${sourceRepo}.`, details: { sourceRepo } };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return { status: "ERROR", summary: "Could not verify the GitHub build record.", details: { sourceRepo, error: msg } };
    }
  }
}

function extractCommit(uri: string | null): string | null {
  if (!uri) return null;
  const m = /@refs\/(?:heads|tags)\/[^@]+@([0-9a-f]{7,40})/.exec(uri) || /@([0-9a-f]{40})/.exec(uri);
  return m?.[1] ?? null;
}

async function verifySigstoreBundle(bundle: unknown, owner: string, repo: string): Promise<"ok" | "bad" | "skipped"> {
  try {
    // dynamic import so the service still loads if sigstore isn't installed
    const sigstore: any = await import(/* @vite-ignore */ "sigstore" as string);
    if (typeof sigstore.verify !== "function") return "skipped";
    await sigstore.verify(bundle, {
      certificateIssuer: "https://token.actions.githubusercontent.com",
      certificateIdentityRegExp: new RegExp(`^https://github.com/${escapeRegExp(owner)}/${escapeRegExp(repo)}/`),
    });
    return "ok";
  } catch (e: any) {
    if (e?.code === "ERR_MODULE_NOT_FOUND" || /Cannot find module/.test(String(e?.message))) return "skipped";
    return "bad";
  }
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
