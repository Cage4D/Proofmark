import "dotenv/config";
import { z } from "zod";

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1).default("postgresql://proofmark:proofmark@127.0.0.1:5433/proofmark?schema=public"),
  CORS_ORIGIN: z.string().min(1).default("http://localhost:3000,http://127.0.0.1:3000"),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  /**
   * Header our own proxy sets to the visitor's address, for hosts where counting proxy hops doesn't
   * work. Render sits behind Cloudflare, which overwrites this header, so a visitor can't fake it.
   */
  CLIENT_IP_HEADER: z.string().min(1).optional().default(process.env.RENDER ? "cf-connecting-ip" : ""),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  STELLAR_NETWORK: z.enum(["testnet", "mainnet"]).default("testnet"),
  STELLAR_RPC_URL: z.string().url().default("https://soroban-testnet.stellar.org"),
  STELLAR_NETWORK_PASSPHRASE: z.string().min(1).default("Test SDF Network ; September 2015"),
  HORIZON_URL: z.string().url().default("https://horizon-testnet.stellar.org"),

  PUBLIC_API_URL: z.string().url().default("http://127.0.0.1:4000"),
  PUBLIC_WEB_URL: z.string().url().default("http://127.0.0.1:3000"),

  GITHUB_TOKEN: z.string().optional(),
  REBUILD_REPO: z.string().optional(),
  REBUILD_CALLBACK_SECRET: z.string().optional(),
  REBUILD_WORKFLOW: z.string().default("rebuild.yml"),
  /** Lets a local copy run rebuilds in its own Docker. Leave it off on a public server. */
  LOCAL_REBUILDS: z.stringbool().default(false),
  ADMIN_TOKEN: z.string().optional(),

  VERDICTS_CONTRACT_ID: z.string().optional(),
  VERIFIER_SECRET: z.string().optional(),
  DEMO_ISSUER_SECRET: z.string().optional(),
  DEMO_VAULT_ID: z.string().optional(),
  DEMO_COPYCAT_ID: z.string().optional(),
  DEMO_TOKEN_ID: z.string().optional(),
  REGISTRY_CONTRACT_ID: z.string().optional(),
}).superRefine((value, ctx) => {
  // PUBLIC_API_URL is written into every on-chain verdict, so a localhost value would be recorded for good.
  if (value.NODE_ENV !== "production") return;
  for (const key of ["PUBLIC_API_URL", "PUBLIC_WEB_URL"] as const) {
    if (["localhost", "127.0.0.1"].includes(new URL(value[key]).hostname)) {
      ctx.addIssue({ code: "custom", path: [key], message: "must be the public URL in production" });
    }
  }
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | null = null;

export function loadEnv(): Env {
  if (cached) return cached;
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const message = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${message}`);
  }
  cached = parsed.data;
  return cached;
}

export function env(): Env {
  return loadEnv();
}
