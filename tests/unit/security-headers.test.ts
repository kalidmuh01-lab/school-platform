import { describe, expect, it } from "vitest";
import { securityHeaders } from "@/lib/security-headers";

const get = (dev: boolean) => Object.fromEntries(securityHeaders(dev).map((h) => [h.key, h.value]));

describe("securityHeaders (R18)", () => {
  it("forbids framing in two ways (clickjacking)", () => {
    const h = get(false);
    expect(h["X-Frame-Options"]).toBe("DENY");
    expect(h["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
  });
  it("sets the basic hardening headers", () => {
    const h = get(false);
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["Permissions-Policy"]).toContain("camera=()");
    expect(h["Strict-Transport-Security"]).toMatch(/^max-age=\d{8}/);
  });
  it("keeps scripts and forms on our own origin", () => {
    const csp = get(false)["Content-Security-Policy"];
    for (const part of ["default-src 'self'", "base-uri 'self'", "form-action 'self'", "object-src 'none'", "img-src 'self' data: blob:"]) {
      expect(csp).toContain(part);
    }
    expect(csp).not.toContain("unsafe-eval");
  });
  it("allows eval only in development (Next.js dev server needs it)", () => {
    expect(get(true)["Content-Security-Policy"]).toContain("'unsafe-eval'");
  });
});
