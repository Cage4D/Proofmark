import path from "node:path";
import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  transpilePackages: ["@proofmark/shared", "@proofmark/guard"],
  // Files named page.dev.tsx (the /dev/ui component gallery) are routes in development only.
  pageExtensions: isDev ? ["dev.tsx", "tsx", "ts"] : ["tsx", "ts"],
  // Pin the workspace root to the repo: a stray ~/package-lock.json makes
  // Next infer $HOME as root and trace chunks outside .next.
  outputFileTracingRoot: path.join(__dirname, "../.."),
};

export default nextConfig;
