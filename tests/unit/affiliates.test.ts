import { describe, expect, it } from "vitest";
import { normalizeReferralCode, parseAffiliateForm, parseIsoDate, parsePaymentForm } from "@/lib/affiliates";

const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

describe("normalizeReferralCode", () => {
  it("accepts codes typed with spaces, dashes or lower case", () => {
    expect(normalizeReferralCode("abcd-efgh")).toBe("ABCDEFGH");
    expect(normalizeReferralCode(" K7M2 P9QR ")).toBe("K7M2P9QR");
  });
  it("refuses look-alike characters and wrong lengths", () => {
    for (const bad of ["", "ABCDEFG", "ABCDEFGHJ", "ABCDEFG0", "ABCDEFGO", "ABCDEFGI", "ABCDEFG1", "ABC'EFGH"]) {
      expect(normalizeReferralCode(bad), bad).toBeNull();
    }
  });
});

describe("parseAffiliateForm", () => {
  it("reads a full form", () => {
    expect(parseAffiliateForm(form({
      full_name: " Asha Ali ", email: "asha@example.test", phone: "+254 700 000 001",
      rate: "20", status: "active", payout_details: "M-Pesa 0700 000 001",
    }))).toEqual({
      full_name: "Asha Ali", email: "asha@example.test", phone: "+254 700 000 001",
      commission_rate: "0.2000", status: "active", payout_details: "M-Pesa 0700 000 001",
    });
  });
  it("empty optional fields become null; default rate 20% and status active", () => {
    expect(parseAffiliateForm(form({ full_name: "Bilal" }))).toEqual({
      full_name: "Bilal", email: null, phone: null, commission_rate: "0.2000", status: "active", payout_details: null,
    });
  });
  it("refuses bad input", () => {
    expect(parseAffiliateForm(form({ full_name: "B" }))).toBeNull();
    expect(parseAffiliateForm(form({ full_name: "Bilal", email: "no-at" }))).toBeNull();
    expect(parseAffiliateForm(form({ full_name: "Bilal", phone: "call me" }))).toBeNull();
    expect(parseAffiliateForm(form({ full_name: "Bilal", rate: "60" }))).toBeNull();
    expect(parseAffiliateForm(form({ full_name: "Bilal", status: "deleted" }))).toBeNull();
    expect(parseAffiliateForm(form({ full_name: "Bilal", payout_details: "x".repeat(501) }))).toBeNull();
  });
  it("never reads a referral code or a user id from the form", () => {
    const parsed = parseAffiliateForm(form({ full_name: "Bilal", referral_code: "AAAAAAAA", user_id: "x" }));
    expect(parsed && Object.keys(parsed)).not.toContain("referral_code");
    expect(parsed && Object.keys(parsed)).not.toContain("user_id");
  });
});

describe("parseIsoDate", () => {
  it("accepts real dates only", () => {
    expect(parseIsoDate("2026-02-28")).toBe("2026-02-28");
    expect(parseIsoDate("2026-02-30")).toBeNull();
    expect(parseIsoDate("2026-2-3")).toBeNull();
    expect(parseIsoDate("")).toBeNull();
  });
});

describe("parsePaymentForm", () => {
  const today = "2026-12-03";
  it("reads a payment in minor units", () => {
    expect(parsePaymentForm(form({ amount: "5,000.50", currency: "KES", paid_on: "2026-12-01", period_label: "Term 1 2027", reference: "MPESA-QX1" }), today))
      .toEqual({ amount_minor: 500050, currency: "KES", paid_on: "2026-12-01", period_label: "Term 1 2027", reference: "MPESA-QX1" });
  });
  it("refuses bad amounts, currencies and future or very old dates", () => {
    const ok = { amount: "10", currency: "USD", paid_on: "2026-12-03" };
    expect(parsePaymentForm(form(ok), today)).not.toBeNull();
    expect(parsePaymentForm(form({ ...ok, amount: "0" }), today)).toBeNull();
    expect(parsePaymentForm(form({ ...ok, amount: "-10" }), today)).toBeNull();
    expect(parsePaymentForm(form({ ...ok, currency: "EUR" }), today)).toBeNull();
    expect(parsePaymentForm(form({ ...ok, paid_on: "2026-12-05" }), today)).toBeNull();
    expect(parsePaymentForm(form({ ...ok, paid_on: "2019-12-31" }), today)).toBeNull();
    expect(parsePaymentForm(form({ ...ok, reference: "r".repeat(121) }), today)).toBeNull();
  });
  it("never reads a school id or a reversal from the form", () => {
    const parsed = parsePaymentForm(form({ amount: "10", currency: "USD", paid_on: "2026-12-03", school_id: "x", reverses_payment_id: "y" }), today);
    expect(Object.keys(parsed ?? {})).toEqual(["amount_minor", "currency", "paid_on", "period_label", "reference"]);
  });
});
