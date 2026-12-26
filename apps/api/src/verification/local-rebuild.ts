import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { env } from "../config";

const DOCKER_TIMEOUT_MS = 10_000;

/** A copy that can't start rebuilds on GitHub runs them itself, if it is allowed to and Docker is there. */
export async function canRebuildLocally(): Promise<boolean> {
  if (!env().LOCAL_REBUILDS || env().GITHUB_TOKEN) return false;
  return promisify(execFile)("docker", ["info"], { timeout: DOCKER_TIMEOUT_MS }).then(() => true, () => false);
}
