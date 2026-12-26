export const EXPLORER = "https://stellar.expert/explorer/testnet";
export const GITHUB_REPO = "https://github.com/Cage4D/Proofmark";
export const GUARD_PACKAGE = "https://www.npmjs.com/package/@proofmark/guard";

export const GUARD_INSTALL = "npm install @proofmark/guard";

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:4000";
export const VERDICT_CONTRACT_ID = process.env.NEXT_PUBLIC_VERDICT_CONTRACT_ID || "CAYS2GXLFGALX4QOHX42EPY72SITEAKXHDMHBMSS6CZLZH7OZVOAI67O";
/** The account that signs verdicts into that contract. */
export const VERIFIER_ADDRESS = process.env.NEXT_PUBLIC_VERIFIER_ADDRESS || "GDJHDCVK5GLQUZ4YCCIDDMF3B4UH5NQIB4SBLKXZAAZP7BPJZJVQ5BJA";

export const SITE_ORIGIN = process.env.NEXT_PUBLIC_SITE_URL ?? "https://proofmark-puce.vercel.app";
export const DEMO_VAULT_ID = "CD7MGLW4L7BP3QYEKMLDDMC7YDC5R2K5QLB5W57EP2M6JLCSO7X6NJYN";
export const DEMO_COPYCAT_ID = "CCXAHLIANF77A23MG3QUIJ5FEDX2LGZHYVPQQ6Y7ZFBJBLTLXOTCGYDV";

export const txUrl = (hash: string) => `${EXPLORER}/tx/${hash}`;
export const contractUrl = (id: string) => `${EXPLORER}/contract/${id}`;

/** "github:owner/repo" or a plain URL to a link; anything else is not linkable. */
export function repoUrl(source: string): string | null {
  if (source.startsWith("github:")) return `https://github.com/${source.slice("github:".length)}`;
  return source.startsWith("https://") ? source : null;
}

/** GitHub signs records with "repo/.github/workflows/x.yml@refs/heads/main", which isn't a page. The file at that ref is. */
export function evidenceUrl(value: string): string {
  return value.replace(/^(https:\/\/github\.com\/[^/]+\/[^/]+)\/(\.github\/workflows\/[^@]+)@(?:refs\/(?:heads|tags)\/)?(.+)$/, "$1/blob/$3/$2");
}

export function badgeMarkdown(network: string, id: string, siteOrigin: string): string {
  return `[![Proofmark](${API_BASE}/v1/badge/${network}/${id}.svg)](${siteOrigin}/c/${network}/${id})`;
}
