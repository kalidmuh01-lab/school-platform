import type { NextConfig } from "next";
import { rootDomain } from "./src/lib/env";
import { securityHeaders, staticAssetCsp } from "./src/lib/security-headers";

const dev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Load exceljs from node_modules on the server instead of bundling it. Its unzipper dependency has an
  // optional require of an S3 client that the bundler cannot resolve; the app only reads uploads in memory.
  serverExternalPackages: ["exceljs"],
  output: process.env.STANDALONE ? "standalone" : undefined,
  // Dev only: let school hosts (alpha.localhost etc.) use the dev server's live reload, so pages become interactive.
  allowedDevOrigins: dev ? [`*.${rootDomain()}`] : undefined,
  async headers() {
    return [
      // Pages and routes get their CSP (with a per-request nonce) from src/proxy.ts.
      { source: "/:path*", headers: securityHeaders() },
      // Icons and images skip the proxy: they get a CSP that runs nothing.
      { source: "/:file((?:.*/)?[^/]+\\.(?:svg|png|jpg|jpeg|webp|ico))", headers: [{ key: "Content-Security-Policy", value: staticAssetCsp() }] },
    ];
  },
};

export default nextConfig;
