export const EXPLORER = "https://stellar.expert/explorer/testnet";
export const GITHUB_REPO = "https://github.com/Cage4D/Proofmark";
export const GUARD_PACKAGE = `${GITHUB_REPO}/tree/main/packages/guard`;

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:4010";
export const VERDICT_CONTRACT_ID = process.env.NEXT_PUBLIC_VERDICT_CONTRACT_ID || null;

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
