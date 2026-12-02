import { describe, expect, it } from "vitest";
import { parseYearEnd } from "@/lib/year-end";

const get = (m: Record<string, string>) => (k: string) => m[k];

describe("year-end form", () => {
  it("accepts a valid new year", () => {
    expect(parseYearEnd(get({ name: " 2027 ", startsOn: "2027-01-04", endsOn: "2027-11-26" })))
      .toEqual({ name: "2027", startsOn: "2027-01-04", endsOn: "2027-11-26" });
  });
  it("refuses end before start, fake dates and empty names", () => {
    expect(parseYearEnd(get({ name: "2027", startsOn: "2027-11-26", endsOn: "2027-01-04" }))).toBeNull();
    expect(parseYearEnd(get({ name: "2027", startsOn: "2027-02-30", endsOn: "2027-11-26" }))).toBeNull();
    expect(parseYearEnd(get({ name: "", startsOn: "2027-01-04", endsOn: "2027-11-26" }))).toBeNull();
    expect(parseYearEnd(get({ name: "x".repeat(51), startsOn: "2027-01-04", endsOn: "2027-11-26" }))).toBeNull();
  });
});
