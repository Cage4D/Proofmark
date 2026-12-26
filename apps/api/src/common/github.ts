import { env } from "../config";

const API_BASE = "https://api.github.com";
const TIMEOUT_MS = 15_000;

/** Calls the GitHub API, with our token when there is one. `target` is a path, or a full URL that GitHub gave us. */
export function githubFetch(target: string, init: { method?: string; json?: unknown; anonymous?: boolean } = {}): Promise<Response> {
  const token = init.anonymous ? undefined : env().GITHUB_TOKEN;
  return fetch(target.startsWith("https://") ? target : `${API_BASE}${target}`, {
    method: init.method ?? "GET",
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "proofmark",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.json === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: init.json === undefined ? undefined : JSON.stringify(init.json),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}
