export const EXPLORER = "https://stellar.expert/explorer/testnet";
export const GITHUB_REPO = "https://github.com/Cage4D/Proofmark";
export const GUARD_PACKAGE = `${GITHUB_REPO}/tree/main/packages/guard`;

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:4000";
export const VERDICT_CONTRACT_ID = process.env.NEXT_PUBLIC_VERDICT_CONTRACT_ID || "CDF3JKVTMLZ6LD7F3CEE3P2V6PUWXXIFNSIEEU5RWT4VW7CJG47GJVIC";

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

export function badgeMarkdown(network: string, id: string, siteOrigin: string): string {
  return `[![Proofmark](${API_BASE}/v1/badge/${network}/${id}.svg)](${siteOrigin}/c/${network}/${id})`;
}
