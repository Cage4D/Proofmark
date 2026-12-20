import type { NextConfig } from "next";

import path from "node:path";

const nextConfig: NextConfig = {
  transpilePackages: ["@proofmark/shared"],
  // Pin the workspace root to the repo: a stray ~/package-lock.json makes
  // Next infer $HOME as root and trace chunks outside .next.
  outputFileTracingRoot: path.join(__dirname, "../.."),
};

export default nextConfig;
