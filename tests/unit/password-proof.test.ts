import { describe, expect, it } from "vitest";
import { EMAIL_LINK_MAX_AGE_S, hasFreshEmailLinkProof } from "@/lib/password-proof";

const now = 1_800_000_000;

describe("hasFreshEmailLinkProof (review 2026-12-09, finding 4)", () => {
  it("accepts an invitation or reset link opened within the hour", () => {
    expect(hasFreshEmailLinkProof([{ method: "otp", timestamp: now - 120 }], now)).toBe(true);
    expect(hasFreshEmailLinkProof([{ method: "totp", timestamp: now }, { method: "otp", timestamp: now - 10 }], now)).toBe(true);
  });
  it("refuses a password sign-in (stolen session on a shared computer)", () => {
    expect(hasFreshEmailLinkProof([{ method: "password", timestamp: now - 10 }], now)).toBe(false);
    expect(hasFreshEmailLinkProof([{ method: "password", timestamp: now }, { method: "totp", timestamp: now }], now)).toBe(false);
  });
  it("refuses an old link session", () => {
    expect(hasFreshEmailLinkProof([{ method: "otp", timestamp: now - EMAIL_LINK_MAX_AGE_S - 1 }], now)).toBe(false);
  });
  it("refuses missing, malformed or future claims", () => {
    for (const amr of [undefined, null, "otp", {}, [], [{ method: "otp" }], [{ method: "otp", timestamp: "1" }], [{ method: "otp", timestamp: now + 3600 }]]) {
      expect(hasFreshEmailLinkProof(amr, now)).toBe(false);
    }
  });
});
