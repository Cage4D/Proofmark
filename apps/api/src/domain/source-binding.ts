const GITHUB_REPO = /^github:([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/;

/**
 * True when a source archive can only have been published by someone who can write to `sourceRepo`.
 *
 * A contract names its own repo and its own archive, so matching bytes alone prove nothing about
 * the repo: anyone can rebuild their own code and claim it came from yours.
 *
 * Release assets and tag archives need write access. Archives addressed by commit or by pull
 * request do not, because GitHub serves commits from forks under the parent repo's address.
 */
export function isPublishedByRepo(sourceUri: string | null | undefined, sourceRepo: string | null | undefined): boolean {
  const repo = GITHUB_REPO.exec(sourceRepo?.trim() ?? "");
  if (!repo || !sourceUri) return false;

  let url: URL;
  try {
    url = new URL(sourceUri);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.host !== "github.com" || url.username || url.password) return false;
  // Encoded separators could be read as a different path by GitHub than by us.
  if (/%(2e|2f|5c|25)/i.test(url.pathname)) return false;

  const [owner, name, ...rest] = url.pathname.slice(1).split("/");
  if (owner?.toLowerCase() !== repo[1].toLowerCase() || name?.toLowerCase() !== repo[2].toLowerCase()) return false;

  const path = rest.join("/");
  return /^releases\/download\/[^/]+\/[^/]+$/.test(path) || /^archive\/refs\/tags\/.+$/.test(path);
}
