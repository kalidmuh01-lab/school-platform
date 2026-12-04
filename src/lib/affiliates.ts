/** Form parsing for the affiliate program (super admin console). Access is checked in the database. */
import { isCurrency, parseAmount, parseRatePercent, type Currency } from "@/lib/money";

export const AFFILIATE_STATUSES = ["active", "paused", "ended"] as const;
export type AffiliateStatus = (typeof AFFILIATE_STATUSES)[number];

export type AffiliateInput = {
  full_name: string;
  email: string | null;
  phone: string | null;
  commission_rate: string;
  status: AffiliateStatus;
  payout_details: string | null;
};

export type PaymentInput = {
  amount_minor: number;
  currency: Currency;
  paid_on: string;
  period_label: string | null;
  reference: string | null;
};

/** Same alphabet as private.new_referral_code(): no 0/O or 1/I. */
const CODE = /^[A-HJ-NP-Z2-9]{8}$/;

/** "abcd-efgh" -> "ABCDEFGH", or null when it cannot be a referral code. */
export function normalizeReferralCode(raw: string): string | null {
  const code = raw.toUpperCase().replace(/[\s-]/g, "");
  return CODE.test(code) ? code : null;
}

/** "YYYY-MM-DD" that is a real calendar date, else null. */
export function parseIsoDate(raw: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const d = new Date(`${raw}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === raw ? raw : null;
}

function optional(form: FormData, key: string, max: number): string | null | undefined {
  const v = String(form.get(key) ?? "").trim();
  if (v === "") return null;
  return v.length <= max ? v : undefined;
}

export function parseAffiliateForm(form: FormData): AffiliateInput | null {
  const full_name = String(form.get("full_name") ?? "").trim();
  if (full_name.length < 2 || full_name.length > 200) return null;
  const email = optional(form, "email", 320);
  if (email === undefined || (email !== null && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))) return null;
  const phone = optional(form, "phone", 20);
  if (phone === undefined || (phone !== null && !/^\+?[0-9 ]{6,20}$/.test(phone))) return null;
  const rateRaw = String(form.get("rate") ?? "").trim();
  const commission_rate = rateRaw === "" ? "0.2000" : parseRatePercent(rateRaw);
  if (!commission_rate) return null;
  const statusRaw = String(form.get("status") ?? "active");
  const status = AFFILIATE_STATUSES.find((s) => s === statusRaw);
  if (!status) return null;
  const payout_details = optional(form, "payout_details", 500);
  if (payout_details === undefined) return null;
  return { full_name, email, phone, commission_rate, status, payout_details };
}

/** A payment from the form. `today` is "YYYY-MM-DD"; one day ahead is allowed (time zones). */
export function parsePaymentForm(form: FormData, today: string): PaymentInput | null {
  const amount_minor = parseAmount(String(form.get("amount") ?? ""));
  if (amount_minor === null) return null;
  const currency = String(form.get("currency") ?? "");
  if (!isCurrency(currency)) return null;
  const paid_on = parseIsoDate(String(form.get("paid_on") ?? ""));
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);
  if (!paid_on || paid_on < "2020-01-01" || paid_on > tomorrow) return null;
  const period_label = optional(form, "period_label", 80);
  const reference = optional(form, "reference", 120);
  if (period_label === undefined || reference === undefined) return null;
  return { amount_minor, currency, paid_on, period_label, reference };
}
