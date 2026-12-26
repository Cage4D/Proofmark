import path from "node:path";
import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Without this the site builds fine and then every check fails, because it calls itself or localhost.
const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL;
if (process.env.VERCEL && (!apiBase || new URL(apiBase).hostname === process.env.VERCEL_PROJECT_PRODUCTION_URL)) {
  console.warn("\n  NEXT_PUBLIC_API_BASE_URL must be the API's own URL, not this site's. Checks and the demo won't work.\n");
}

const nextConfig: NextConfig = {
  transpilePackages: ["@proofmark/shared", "@proofmark/guard"],
  // Files named page.dev.tsx (the /dev/ui component gallery) are routes in development only.
  pageExtensions: isDev ? ["dev.tsx", "tsx", "ts"] : ["tsx", "ts"],
  // Pin the workspace root to the repo: a stray ~/package-lock.json makes
  // Next infer $HOME as root and trace chunks outside .next.
  outputFileTracingRoot: path.join(__dirname, "../.."),
  // We served 0.1.0 from here before it was on npm. Installs that still point at it keep working.
  redirects: async () => [
    {
      source: "/proofmark-guard-0.1.0.tgz",
      destination: "https://registry.npmjs.org/@proofmark/guard/-/guard-0.1.0.tgz",
      permanent: true,
    },
  ],
};

export default nextConfig;
