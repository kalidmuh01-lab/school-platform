import { describe, expect, it } from "vitest";
import { classifyHost, normalizeHost, pinForwardedHost, requestHost } from "@/lib/host";

describe("normalizeHost", () => {
  it("lower-cases and strips the port", () => {
    expect(normalizeHost("Alpha.Localhost:3000")).toBe("alpha.localhost");
  });
  it("rejects missing, IPv6 and malformed hosts", () => {
    expect(normalizeHost(null)).toBe("");
    expect(normalizeHost("[::1]:3000")).toBe("");
    expect(normalizeHost("evil.com/../x")).toBe("");
    expect(normalizeHost("a b.com")).toBe("");
  });
});

describe("classifyHost", () => {
  const root = "schools.example";
  it("knows the root and admin hosts", () => {
    expect(classifyHost("schools.example", root)).toBe("root");
    expect(classifyHost("www.schools.example", root)).toBe("root");
    expect(classifyHost("admin.schools.example", root)).toBe("admin");
  });
  it("treats everything else as a school host to look up", () => {
    expect(classifyHost("alpha.schools.example", root)).toBe("school");
    expect(classifyHost("admin.schools.example.evil.com", root)).toBe("school");
    expect(classifyHost("portal.alpha-academy.example", root)).toBe("school");
  });
  it("accepts PLATFORM_ADMIN_HOST as an extra admin host, only when set and exact", () => {
    const tunnel = "cake-burke-excess-picnic.trycloudflare.com";
    expect(classifyHost(tunnel, root)).toBe("school");
    expect(classifyHost(tunnel, root, tunnel)).toBe("admin");
    expect(classifyHost("admin.schools.example", root, tunnel)).toBe("admin");
    expect(classifyHost(`x.${tunnel}`, root, tunnel)).toBe("school");
  });
});

describe("requestHost", () => {
  const h = (m: Record<string, string>) => ({ get: (n: string) => m[n] ?? null });
  it("uses x-forwarded-host first (kept by Next after a server-action redirect)", () => {
    expect(requestHost(h({ host: "localhost:3000", "x-forwarded-host": "alpha.localhost:3000" }))).toBe("alpha.localhost");
  });
  it("takes only the first forwarded value", () => {
    expect(requestHost(h({ "x-forwarded-host": "Alpha.example.test, evil.test" }))).toBe("alpha.example.test");
  });
  it("falls back to host", () => {
    expect(requestHost(h({ host: "bravo.localhost:3000" }))).toBe("bravo.localhost");
  });
  it("returns empty for a malformed host", () => {
    expect(requestHost(h({ host: "bad host!" }))).toBe("");
  });
});

describe("pinForwardedHost (R7)", () => {
  it("replaces a client-sent x-forwarded-host with the real host", () => {
    const h = new Headers({ host: "alpha.localhost:3000", "x-forwarded-host": "bravo.localhost" });
    pinForwardedHost(h);
    expect(requestHost(h)).toBe("alpha.localhost");
  });
  it("keeps a matching header and drops it when there is no host", () => {
    const same = new Headers({ host: "alpha.localhost", "x-forwarded-host": "alpha.localhost" });
    pinForwardedHost(same);
    expect(same.get("x-forwarded-host")).toBe("alpha.localhost");
    const none = new Headers({ "x-forwarded-host": "bravo.localhost" });
    pinForwardedHost(none);
    expect(none.get("x-forwarded-host")).toBeNull();
  });
  it("keeps the header on Next's internal re-fetch after a server action (host = localhost)", () => {
    const h = new Headers({ host: "localhost:3000", "x-forwarded-host": "alpha.localhost:3000" });
    pinForwardedHost(h);
    expect(requestHost(h)).toBe("alpha.localhost");
  });
});
