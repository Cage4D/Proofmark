/**
 * Packs @proofmark/guard into apps/web/public. That file is what gets published:
 *   npm publish apps/web/public/proofmark-guard-<version>.tgz --access public
 * It also runs before the site is built, so links to the copy we served before npm keep working.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const guard = fileURLToPath(new URL("../packages/guard", import.meta.url));
const site = fileURLToPath(new URL("../apps/web/public", import.meta.url));

mkdirSync(site, { recursive: true });
execFileSync("pnpm", ["pack", "--pack-destination", site], { cwd: guard, stdio: ["ignore", "ignore", "inherit"] });
