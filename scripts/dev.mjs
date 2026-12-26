/** Starts the database, the API (:4000) and the site (:3000). Ctrl+C stops them. */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { API_ENV_FILE, isPortOpen, ROOT, startDatabase } from "./database.mjs";

async function main() {
  if (!existsSync(API_ENV_FILE)) throw new Error("This copy isn't set up yet. Run `pnpm run setup` first.");
  for (const [port, what] of [[4000, "API"], [3000, "site"]]) {
    if (await isPortOpen(port)) throw new Error(`Port ${port} is in use, and the ${what} needs it. Stop what is using it, then try again.`);
  }

  const database = await startDatabase();
  const child = spawn("pnpm", ["--parallel", "--filter", "@proofmark/api", "--filter", "@proofmark/web", "dev"], {
    cwd: ROOT,
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: database.url },
    shell: process.platform === "win32",
  });
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
  child.once("error", (error) => {
    console.error(error.message);
    process.exit(1);
  });
  child.once("exit", async (code) => {
    await database.stop();
    process.exit(code ?? 0);
  });
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
