import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  commissionMinor, formatMinor, formatRate, isCurrency, monthOf, monthRange, parseAmount, parseRatePercent, rateUnits,
} from "@/lib/money";

describe("parseAmount", () => {
  it("reads whole and decimal amounts into minor units", () => {
    expect(parseAmount("5000")).toBe(500000);
    expect(parseAmount("5,000.5")).toBe(500050);
    expect(parseAmount(" 123.48 ")).toBe(12348);
    expect(parseAmount("0.01")).toBe(1);
    expect(parseAmount("1 000")).toBe(100000);
  });
  it("refuses zero, negatives, too many decimals, words and huge amounts", () => {
    for (const bad of ["", "0", "0.00", "-5", "1.234", "abc", "1e5", "12.3.4", "1000000001", "Infinity", "0x10"]) {
      expect(parseAmount(bad), bad).toBeNull();
    }
  });
  it("is exact for every cent amount (no floating point drift)", () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 100_000_000_000 }), (minor) => {
      const text = `${Math.floor(minor / 100)}.${String(minor % 100).padStart(2, "0")}`;
      expect(parseAmount(text)).toBe(minor);
    }));
  });
});

describe("formatMinor", () => {
  it("shows the currency, thousands and two decimals", () => {
    expect(formatMinor(500000, "KES")).toBe("KES 5,000.00");
    expect(formatMinor(2470, "USD")).toBe("USD 24.70");
    expect(formatMinor(-2470, "KES")).toBe("KES -24.70");
    expect(formatMinor(0, "SOS")).toBe("SOS 0.00");
    expect(formatMinor("123456789012", "KES")).toBe("KES 1,234,567,890.12");
  });
  it("round-trips with parseAmount", () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 100_000_000_000 }), (minor) => {
      expect(parseAmount(formatMinor(minor, "KES").slice(4))).toBe(minor);
    }));
  });
});

describe("rates", () => {
  it("reads a percent from the form into a 4-decimal rate", () => {
    expect(parseRatePercent("20")).toBe("0.2000");
    expect(parseRatePercent("12.5")).toBe("0.1250");
    expect(parseRatePercent("0.01")).toBe("0.0001");
    expect(parseRatePercent("50")).toBe("0.5000");
  });
  it("refuses 0, more than 50% and bad input", () => {
    for (const bad of ["", "0", "50.01", "60", "-5", "abc", "20.001", "100"]) expect(parseRatePercent(bad), bad).toBeNull();
  });
  it("shows a rate as a percent", () => {
    expect(formatRate("0.2000")).toBe("20%");
    expect(formatRate("0.1250")).toBe("12.5%");
    expect(formatRate(0.25)).toBe("25%");
    expect(formatRate("0.0001")).toBe("0.01%");
  });
  it("rateUnits gives ten-thousandths", () => {
    expect(rateUnits("0.2")).toBe(2000);
    expect(rateUnits(0.1)).toBe(1000);
    expect(rateUnits("0.12345")).toBeNull();
  });
});

describe("commissionMinor (same rule as the database trigger)", () => {
  it("is 20% of the payment in minor units", () => {
    expect(commissionMinor(500000, "0.2000")).toBe(100000);
    expect(commissionMinor(12348, "0.2000")).toBe(2470);
    expect(commissionMinor(100000, "0.25")).toBe(25000);
  });
  it("rounds half away from zero like Postgres numeric round()", () => {
    expect(commissionMinor(15, "0.1")).toBe(2);
    expect(commissionMinor(25, "0.1")).toBe(3);
    expect(commissionMinor(-15, "0.1")).toBe(-2);
    expect(commissionMinor(14, "0.1")).toBe(1);
    expect(commissionMinor(1, "0.2")).toBe(0);
  });
  it("never moves more than half a cent from the exact value, and never exceeds the payment", () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 100_000_000_000 }), fc.integer({ min: 1, max: 5000 }), (amount, units) => {
      const rate = `0.${String(units).padStart(4, "0")}`;
      const c = commissionMinor(amount, rate);
      const exactTimes10k = BigInt(amount) * BigInt(units);
      const diff = BigInt(c) * 10000n - exactTimes10k;
      expect(diff <= 5000n && diff >= -5000n).toBe(true);
      expect(c).toBeLessThanOrEqual(amount);
      expect(commissionMinor(-amount, rate) + c).toBe(0);
    }));
  });
});

describe("months and currencies", () => {
  it("monthRange gives [first day, first day of next month)", () => {
    expect(monthRange("2026-02")).toEqual({ from: "2026-02-01", to: "2026-03-01" });
    expect(monthRange("2026-12")).toEqual({ from: "2026-12-01", to: "2027-01-01" });
    for (const bad of [undefined, "", "2026-13", "2026-00", "26-01", "2026-1", "1999-01", "2026-02-01"]) expect(monthRange(bad), String(bad)).toBeNull();
  });
  it("monthOf uses the date's own year and month", () => {
    expect(monthOf(new Date(Date.UTC(2026, 0, 31, 12)))).toBe("2026-01");
  });
  it("knows the currencies we take", () => {
    expect(isCurrency("KES")).toBe(true);
    expect(isCurrency("USD")).toBe(true);
    expect(isCurrency("SOS")).toBe(true);
    expect(isCurrency("kes")).toBe(false);
    expect(isCurrency("EUR")).toBe(false);
  });
});
