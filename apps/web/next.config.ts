import type { NextConfig } from "next";

const apiRewriteBase =
  process.env.BOUNDEDOPS_API_REWRITE?.replace(/\/$/, "") ?? "http://47.85.30.140";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${apiRewriteBase}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
