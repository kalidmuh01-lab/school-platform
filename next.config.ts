import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  output: process.env.STANDALONE ? "standalone" : undefined,
};

export default nextConfig;
