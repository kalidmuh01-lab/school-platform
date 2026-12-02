import { describe, expect, it } from "vitest";
import { classifyHost, normalizeHost, requestHost } from "@/lib/host";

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
