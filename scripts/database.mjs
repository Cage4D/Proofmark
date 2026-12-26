/**
 * Starts the Postgres that a local copy uses. With Docker running it is the one in docker-compose.yml.
 * Without Docker it is PGlite, a real Postgres compiled to WebAssembly, so nothing has to be installed.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { connect } from "node:net";
import { resolve } from "node:path";
import { parseEnv } from "node:util";

export const ROOT = resolve(import.meta.dirname, "..");
export const API_ENV_FILE = resolve(ROOT, "apps/api/.env");
const PGLITE_DATA = resolve(ROOT, ".data/pglite");

export const readApiEnv = () => (existsSync(API_ENV_FILE) ? parseEnv(readFileSync(API_ENV_FILE, "utf8")) : {});

export function isPortOpen(port, host = "127.0.0.1") {
  return new Promise((done) => {
    const socket = connect({ port, host, timeout: 1000 });
    const finish = (open) => {
      socket.destroy();
      done(open);
    };
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
    socket.once("timeout", () => finish(false));
  });
}

const hasDocker = () => spawnSync("docker", ["compose", "version"], { timeout: 10_000 }).status === 0
  && spawnSync("docker", ["info"], { stdio: "ignore", timeout: 10_000 }).status === 0;

/** Returns the address to connect to, and `stop` for a database that only lives as long as this program. */
export async function startDatabase() {
  const configured = process.env.DATABASE_URL ?? readApiEnv().DATABASE_URL;
  if (!configured) throw new Error("DATABASE_URL is missing from apps/api/.env. Run `pnpm run setup` first.");
  const url = new URL(configured);
  const port = Number(url.port || 5432);
  const external = { url: configured, stop: async () => {} };
  if (!["localhost", "127.0.0.1"].includes(url.hostname)) return external;

  if (hasDocker()) {
    const up = spawnSync("docker", ["compose", "up", "-d", "--wait"], {
      cwd: ROOT,
      stdio: "inherit",
      env: { ...process.env, POSTGRES_PORT: String(port) },
    });
    if (up.status === 0) return external;
    throw new Error(`Docker couldn't start Postgres. If port ${port} is taken, change it in DATABASE_URL in apps/api/.env.`);
  }

  if (await isPortOpen(port)) {
    console.log(`Docker isn't running. Using the database that is already on port ${port}.`);
    return external;
  }

  console.log("Docker isn't running, so this uses a built-in Postgres (PGlite). Data is kept in .data/.");
  const { PGlite } = await import("@electric-sql/pglite");
  const { PGLiteSocketServer } = await import("@electric-sql/pglite-socket");
  mkdirSync(PGLITE_DATA, { recursive: true });
  const db = await PGlite.create(PGLITE_DATA);
  const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 10 });
  await server.start();

  // PGlite has one session that every connection shares, so Prisma must not keep prepared statements in it.
  url.pathname = "/postgres";
  url.searchParams.set("connection_limit", "1");
  url.searchParams.set("pool_timeout", "60");
  url.searchParams.set("pgbouncer", "true");
  return {
    url: url.toString(),
    stop: async () => {
      await server.stop();
      await db.close();
    },
  };
}
