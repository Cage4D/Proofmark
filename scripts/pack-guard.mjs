/** Puts the installable @proofmark/guard package where the site can serve it. Runs before the site is built. */
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const guard = fileURLToPath(new URL("../packages/guard", import.meta.url));
const site = fileURLToPath(new URL("../apps/web/public", import.meta.url));

mkdirSync(site, { recursive: true });
execFileSync("pnpm", ["pack", "--pack-destination", site], { cwd: guard, stdio: ["ignore", "ignore", "inherit"] });
