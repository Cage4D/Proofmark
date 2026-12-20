import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  transpilePackages: ["@proofmark/shared", "@proofmark/guard"],
  // Files named page.dev.tsx (the /dev/ui component gallery) are routes in development only.
  pageExtensions: isDev ? ["dev.tsx", "tsx", "ts"] : ["tsx", "ts"],
};

export default nextConfig;
