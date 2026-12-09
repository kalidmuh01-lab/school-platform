import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, createNonce, cspFormTargets, securityHeaders, staticAssetCsp } from "@/lib/security-headers";

const get = () => Object.fromEntries(securityHeaders().map((h) => [h.key, h.value]));
const directive = (csp: string, name: string) => csp.split(";").map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? "";
const NONCE = "AbCdEfGhIjKlMnOpQrStUv==";

describe("securityHeaders (R18)", () => {
  it("forbids framing (clickjacking)", () => {
    expect(get()["X-Frame-Options"]).toBe("DENY");
  });
  it("sets the basic hardening headers", () => {
    const h = get();
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["Permissions-Policy"]).toContain("camera=()");
    expect(h["Strict-Transport-Security"]).toMatch(/^max-age=\d{8}/);
  });
  it("leaves the page CSP to the proxy, which adds a fresh nonce per request (fix 4)", () => {
    expect(get()["Content-Security-Policy"]).toBeUndefined();
  });
});

describe("contentSecurityPolicy (fix 4: nonce instead of 'unsafe-inline' for scripts)", () => {
  it("allows only scripts with this request's nonce, and what they load", () => {
    const script = directive(contentSecurityPolicy({ nonce: NONCE, dev: false }), "script-src");
    expect(script).toBe(`script-src 'self' 'nonce-${NONCE}' 'strict-dynamic'`);
    expect(script).not.toContain("unsafe-inline");
    expect(script).not.toContain("unsafe-eval");
  });
  it("keeps everything else on our own origin and forbids framing", () => {
    const csp = contentSecurityPolicy({ nonce: NONCE, dev: false });
    for (const part of ["default-src 'self'", "base-uri 'self'", "form-action 'self'", "object-src 'none'",
      "img-src 'self' data: blob:", "frame-ancestors 'none'", "connect-src 'self'"]) {
      expect(csp).toContain(part);
    }
  });
  it("allows eval only in development (Next.js dev server needs it)", () => {
    expect(directive(contentSecurityPolicy({ nonce: NONCE, dev: true }), "script-src")).toContain("'unsafe-eval'");
  });
  it("widens form-action only with the given targets", () => {
    const csp = contentSecurityPolicy({ nonce: NONCE, dev: false, formTargets: ["*.example.org:*"] });
    expect(directive(csp, "form-action")).toBe("form-action 'self' *.example.org:*");
  });
  it("refuses a nonce that could break out of the header", () => {
    for (const bad of ["", "abc'; script-src *", "a b", "x".repeat(200)]) {
      expect(() => contentSecurityPolicy({ nonce: bad, dev: false })).toThrow();
    }
  });
});

describe("createNonce", () => {
  it("is base64 of 16 random bytes and new every time", () => {
    const a = createNonce();
    const b = createNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(a).not.toBe(b);
  });
});

describe("cspFormTargets", () => {
  it("lets only /login on the platform host post on to the school hosts", () => {
    expect(cspFormTargets("example.org", "/login", "example.org")).toEqual(["*.example.org:*"]);
    expect(cspFormTargets("www.example.org", "/login", "example.org")).toEqual(["*.example.org:*"]);
  });
  it("adds nothing on a school or admin host, or on other paths", () => {
    expect(cspFormTargets("alpha.example.org", "/login", "example.org")).toEqual([]);
    expect(cspFormTargets("admin.example.org", "/login", "example.org")).toEqual([]);
    expect(cspFormTargets("example.org", "/pricing", "example.org")).toEqual([]);
    expect(cspFormTargets("example.org", "/login/forgot", "example.org")).toEqual([]);
  });
});

describe("staticAssetCsp", () => {
  it("lets icons and images run nothing", () => {
    const csp = staticAssetCsp();
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(directive(csp, "script-src")).toBe("");
  });
});
