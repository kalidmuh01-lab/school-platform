import { describe, expect, it } from "vitest";
import en from "@/i18n/en.json";
import so from "@/i18n/so.json";
import { formatIsoDate } from "@/lib/date-label";

describe("formatIsoDate", () => {
  it("always shows day, month, year with English month names", () => {
    expect(formatIsoDate("2026-12-09", en.dates)).toBe("09 Dec 2026");
    expect(formatIsoDate("2026-08-01", so.dates)).toBe("01 Aug 2026");
    expect(formatIsoDate("2026-07-15", so.dates)).toBe("15 Jul 2026");
  });
  it("uses the same English month names in Somali (owner rule: dates are always English)", () => {
    for (let m = 1; m <= 12; m++) {
      const key = `m${String(m).padStart(2, "0")}` as keyof typeof en.dates;
      expect(so.dates[key]).toBe(en.dates[key]);
    }
  });
  it("has all twelve months in both languages", () => {
    for (const words of [en.dates, so.dates]) {
      for (let m = 1; m <= 12; m++) expect(formatIsoDate(`2026-${String(m).padStart(2, "0")}-01`, words)).toMatch(/^01 \S+ 2026$/);
    }
  });
  it("returns null for empty or impossible dates", () => {
    expect(formatIsoDate("", en.dates)).toBeNull();
    expect(formatIsoDate(undefined, en.dates)).toBeNull();
    expect(formatIsoDate("2026-02-30", en.dates)).toBeNull();
    expect(formatIsoDate("2026-13-01", en.dates)).toBeNull();
    expect(formatIsoDate("09/12/2026", en.dates)).toBeNull();
  });
  it("knows leap years", () => {
    expect(formatIsoDate("2028-02-29", en.dates)).toBe("29 Feb 2028");
    expect(formatIsoDate("2027-02-29", en.dates)).toBeNull();
  });
});
