import type { NextConfig } from "next";
import { rootDomain } from "./src/lib/env";
import { schoolHostsSource, securityHeaders } from "./src/lib/security-headers";

const dev = process.env.NODE_ENV === "development";
/** The platform's own host (and www.), as a full-match pattern for `has: host`. A host name has no other regex characters. */
const rootHost = `(?:www\\.)?${rootDomain().replaceAll(".", "\\.")}`;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  output: process.env.STANDALONE ? "standalone" : undefined,
  // Dev only: let school hosts (alpha.localhost etc.) use the dev server's live reload, so pages become interactive.
  allowedDevOrigins: dev ? [`*.${rootDomain()}`] : undefined,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders(dev) },
      // "Find your school" (/login on the platform host only) redirects its form to the school's
      // own sign-in host. This later rule replaces the CSP above for this one page and host.
      { source: "/login", has: [{ type: "host", value: rootHost }], headers: securityHeaders(dev, [schoolHostsSource(rootDomain())]) },
    ];
  },
};

export default nextConfig;
