/**
 * Money for the affiliate program. Amounts are whole minor units (cents) and rates have at most
 * 4 decimals; parsing, formatting and the commission rule use integer and string work only,
 * never floating point. The database is the source of truth for commissions; commissionMinor
 * is the same rule, for previews and tests.
 */

/** Currencies the super admin can record. All three have 2 minor digits (ISO 4217). */
export const CURRENCIES = ["KES", "USD", "SOS"] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Same cap as the school_payments.amount_minor check in the database. */
export const MAX_MINOR = 100_000_000_000;

export function isCurrency(value: string): value is Currency {
  return (CURRENCIES as readonly string[]).includes(value);
}

/** "5,000.50" -> 500050. Null unless a positive amount with at most 2 decimals, within the cap. */
export function parseAmount(raw: string): number | null {
  const s = raw.trim().replace(/[,\s]/g, "");
  const m = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const minor = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return minor > 0 && minor <= MAX_MINOR ? minor : null;
}

/** 500050 -> "KES 5,000.50"; negatives as "KES -24.70". Accepts the string PostgREST may send. */
export function formatMinor(minor: number | string | bigint, currency: string): string {
  const v = BigInt(minor);
  const abs = v < 0n ? -v : v;
  const whole = (abs / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const cents = (abs % 100n).toString().padStart(2, "0");
  return `${currency} ${v < 0n ? "-" : ""}${whole}.${cents}`;
}

/** A rate ("0.2000" or 0.2) in ten-thousandths (2000). Null if it has more than 4 decimals. */
export function rateUnits(rate: string | number): number | null {
  const m = /^(\d+)(?:\.(\d{1,4}))?$/.exec(String(rate).trim());
  if (!m) return null;
  return Number(m[1]) * 10000 + Number((m[2] ?? "").padEnd(4, "0"));
}

/** Form percent ("20", "12.5") -> rate string for the database ("0.2000"). Above 0, at most 50. */
export function parseRatePercent(raw: string): string | null {
  const m = /^(\d{1,2})(?:\.(\d{1,2}))?$/.exec(raw.trim());
  if (!m) return null;
  const units = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  if (units <= 0 || units > 5000) return null;
  return `0.${String(units).padStart(4, "0")}`;
}

/** "0.1250" -> "12.5%". */
export function formatRate(rate: string | number): string {
  const units = rateUnits(rate) ?? 0;
  const whole = Math.floor(units / 100);
  const frac = String(units % 100).padStart(2, "0").replace(/0+$/, "");
  return `${whole}${frac ? `.${frac}` : ""}%`;
}

/** round(amount * rate), half away from zero: the rule of the database trigger. */
export function commissionMinor(amountMinor: number, rate: string | number): number {
  const units = rateUnits(rate);
  if (units === null) throw new Error("invalid rate");
  const product = BigInt(amountMinor) * BigInt(units);
  const sign = product < 0n ? -1n : 1n;
  const abs = product * sign;
  let q = abs / 10000n;
  if ((abs % 10000n) * 2n >= 10000n) q += 1n;
  return Number(q * sign);
}

/** "2026-02" -> { from: "2026-02-01", to: "2026-03-01" } (to is exclusive). */
export function monthRange(raw: string | undefined): { from: string; to: string } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(raw ?? "");
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (year < 2020 || year > 2100 || month < 1 || month > 12) return null;
  const next = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
  return { from: `${m[1]}-${m[2]}-01`, to: `${next}-01` };
}

/** "YYYY-MM" of a date (UTC). */
export function monthOf(date: Date): string {
  return date.toISOString().slice(0, 7);
}
