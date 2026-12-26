import { X509Certificate } from "@sigstore/core";
import * as sigstore from "sigstore";
import { errorMessage } from "../common/error-utils";

const GITHUB_TOKEN_ISSUER = "https://token.actions.githubusercontent.com";
/** Fulcio certificate extension: "Source Repository URI", the repo whose workflow asked for the signature. */
const OID_SOURCE_REPOSITORY_URI = "1.3.6.1.4.1.57264.1.12";

export type SignatureResult =
  | { status: "ok"; signer: string | null }
  | { status: "bad"; reason: string }
  /** We couldn't reach Sigstore's trust root. That says nothing about the record. */
  | { status: "unavailable"; reason: string };

type BundleWithCertificate = {
  verificationMaterial?: {
    certificate?: { rawBytes?: string };
    x509CertificateChain?: { certificates?: Array<{ rawBytes?: string }> };
  };
};

/**
 * Checks the Sigstore signature on a GitHub build record: that GitHub's identity
 * service issued the certificate, that the transparency log has the entry, and that
 * the certificate names this repo as the source.
 *
 * The source repo comes from its own certificate extension, not from the signer
 * identity. Projects such as Blend sign through a shared build workflow, so the
 * identity names the shared workflow's repo rather than theirs.
 */
export async function verifyAttestationSignature(
  bundle: unknown,
  owner: string,
  repo: string,
): Promise<SignatureResult> {
  const certificate = readCertificate(bundle);
  if (!certificate) return { status: "bad", reason: "The record has no signing certificate." };

  try {
    await sigstore.verify(bundle as Parameters<typeof sigstore.verify>[0], {
      certificateIssuer: GITHUB_TOKEN_ISSUER,
    });
  } catch (error) {
    const reason = errorMessage(error);
    return isTrustRootFailure(error) ? { status: "unavailable", reason } : { status: "bad", reason };
  }

  const signedFor = certificate.extension(OID_SOURCE_REPOSITORY_URI)?.valueObj.subs[0]?.value.toString("utf8");
  if (signedFor?.toLowerCase() !== `https://github.com/${owner}/${repo}`.toLowerCase()) {
    return { status: "bad", reason: `The certificate was issued for ${signedFor ?? "an unnamed repo"}.` };
  }
  return { status: "ok", signer: certificate.subjectAltName ?? null };
}

function readCertificate(bundle: unknown): X509Certificate | null {
  const material = (bundle as BundleWithCertificate | null)?.verificationMaterial;
  const raw = material?.certificate?.rawBytes ?? material?.x509CertificateChain?.certificates?.[0]?.rawBytes;
  if (!raw) return null;
  try {
    return X509Certificate.parse(Buffer.from(raw, "base64"));
  } catch {
    return null;
  }
}

/** Sigstore reports a failed trust-root download as TUFError, or as a plain network error. */
function isTrustRootFailure(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code ?? "";
  return code.startsWith("TUF_") || /ECONN|ENOTFOUND|ETIMEDOUT|fetch failed|network/i.test(errorMessage(error));
}
