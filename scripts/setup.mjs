/**
 * Everything a fresh clone needs before `pnpm dev`: settings, database, your own demo contracts on
 * Stellar testnet, and a first round of real checks. Safe to run again; it keeps what is already there.
 *
 * Run: pnpm run setup
 */
import { spawn } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import { API_ENV_FILE, ROOT, startDatabase } from "./database.mjs";

function pnpm(args, env = {}) {
  return new Promise((done, fail) => {
    const child = spawn("pnpm", args, {
      cwd: ROOT,
      stdio: "inherit",
      env: { ...process.env, ...env },
      shell: process.platform === "win32",
    });
    child.once("error", fail);
    child.once("exit", (code) => (code === 0 ? done() : fail(new Error(`\`pnpm ${args.join(" ")}\` failed.`))));
  });
}
const api = (args, env) => pnpm(["--filter", "@proofmark/api", ...args], env);

async function main() {
  if (!existsSync(API_ENV_FILE)) {
    copyFileSync(`${API_ENV_FILE}.example`, API_ENV_FILE);
    console.log("Created apps/api/.env from the example.");
  }

  // The demo contracts take the longest and need nothing from the other steps.
  const contracts = api(["exec", "tsx", "scripts/local-contracts.ts"]);
  contracts.catch(() => {}); // reported below, where it is awaited

  await pnpm(["--filter", "@proofmark/shared", "build"]);
  await api(["prisma:generate"]);
  const database = await startDatabase();
  try {
    const env = { DATABASE_URL: database.url };
    await api(["exec", "prisma", "db", "push", "--skip-generate"], env);
    await contracts;
    await api(["seed"], env);
  } finally {
    await database.stop();
  }
  console.log("\nReady. Run `pnpm dev`, then open http://localhost:3000");
}

main().catch((error) => {
  console.error(`\nSetup stopped: ${error.message}`);
  process.exit(1);
});
