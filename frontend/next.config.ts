import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // lib/awards.ts reads the award JSON from ../data at runtime. Tracing from the repo root and
  // including those files lets hosts that bundle each route (e.g. Vercel, root directory "frontend")
  // ship the data with the app.
  outputFileTracingRoot: path.join(__dirname, ".."),
  outputFileTracingIncludes: { "/**": ["../data/*.json"] },
  // The landing page is static HTML built with taste-skill (public/home.html);
  // the checker lives at /check, results at /results.
  async rewrites() {
    return { beforeFiles: [{ source: "/", destination: "/home.html" }], afterFiles: [], fallback: [] };
  },
};

export default nextConfig;
