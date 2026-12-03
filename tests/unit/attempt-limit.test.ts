import { describe, expect, it } from "vitest";
import { AttemptLimiter, clientIp } from "@/lib/attempt-limit";

const h = (o: Record<string, string>) => ({ get: (n: string) => o[n.toLowerCase()] ?? null });

describe("AttemptLimiter (R19)", () => {
  const limits = { perKey: 5, perIp: 30, perEmail: 20, windowMs: 15 * 60_000 };

  it("blocks the 6th failure for the same IP and email inside the window", () => {
    const l = new AttemptLimiter(limits);
    for (let i = 0; i < 5; i++) { expect(l.allowed("1.1.1.1", "a@x.test", 0)).toBe(true); l.fail("1.1.1.1", "a@x.test", 0); }
    expect(l.allowed("1.1.1.1", "a@x.test", 1000)).toBe(false);
  });
  it("forgets failures after the window", () => {
    const l = new AttemptLimiter(limits);
    for (let i = 0; i < 5; i++) l.fail("1.1.1.1", "a@x.test", 0);
    expect(l.allowed("1.1.1.1", "a@x.test", limits.windowMs + 1)).toBe(true);
  });
  it("does not let one person lock out another IP for the same email until the email limit", () => {
    const l = new AttemptLimiter(limits);
    for (let i = 0; i < 5; i++) l.fail("6.6.6.6", "victim@x.test", 0);
    expect(l.allowed("2.2.2.2", "victim@x.test", 0)).toBe(true);
  });
  it("limits one email across many IPs (rotating addresses)", () => {
    const l = new AttemptLimiter(limits);
    for (let i = 0; i < 20; i++) l.fail(`10.0.0.${i}`, "a@x.test", 0);
    expect(l.allowed("10.0.1.1", "a@x.test", 0)).toBe(false);
  });
  it("limits one IP across many emails (password spraying)", () => {
    const l = new AttemptLimiter(limits);
    for (let i = 0; i < 30; i++) l.fail("3.3.3.3", `u${i}@x.test`, 0);
    expect(l.allowed("3.3.3.3", "new@x.test", 0)).toBe(false);
  });
  it("a success clears the failures for that IP and email", () => {
    const l = new AttemptLimiter(limits);
    for (let i = 0; i < 4; i++) l.fail("1.1.1.1", "a@x.test", 0);
    l.succeed("1.1.1.1", "a@x.test");
    for (let i = 0; i < 4; i++) l.fail("1.1.1.1", "a@x.test", 0);
    expect(l.allowed("1.1.1.1", "a@x.test", 0)).toBe(true);
  });
  it("keeps memory bounded", () => {
    const l = new AttemptLimiter({ ...limits, maxEntries: 100 });
    for (let i = 0; i < 1000; i++) l.fail(`9.9.${i}.1`, `u${i}@x.test`, 0);
    expect(l.size()).toBeLessThanOrEqual(300);
  });
});

describe("clientIp", () => {
  it("uses the first x-forwarded-for address, then x-real-ip", () => {
    expect(clientIp(h({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }))).toBe("203.0.113.9");
    expect(clientIp(h({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(h({}))).toBe("unknown");
  });
  it("ignores junk", () => {
    expect(clientIp(h({ "x-forwarded-for": "<script>" }))).toBe("unknown");
  });
});
