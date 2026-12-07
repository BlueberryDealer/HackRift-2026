import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The landing page is static HTML built with taste-skill (public/home.html);
  // the checker lives at /check, results at /results.
  async rewrites() {
    return { beforeFiles: [{ source: "/", destination: "/home.html" }], afterFiles: [], fallback: [] };
  },
};

export default nextConfig;
