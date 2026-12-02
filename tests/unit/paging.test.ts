import { describe, expect, it } from "vitest";
import { pageCount, pageParam, pageRange } from "@/lib/paging";

describe("pageParam", () => {
  it("reads a valid page", () => { expect(pageParam("3")).toBe(3); });
  it("falls back to 0 for missing, negative or junk input", () => {
    expect(pageParam(undefined)).toBe(0);
    expect(pageParam("-2")).toBe(0);
    expect(pageParam("abc")).toBe(0);
    expect(pageParam("")).toBe(0);
  });
  it("caps huge pages", () => { expect(pageParam("99999999", 100)).toBe(100); });
});

describe("pageRange", () => {
  it("gives an inclusive range per page", () => {
    expect(pageRange(0, 25)).toEqual([0, 24]);
    expect(pageRange(2, 25)).toEqual([50, 74]);
  });
});

describe("pageCount", () => {
  it("is at least 1 and rounds up", () => {
    expect(pageCount(0, 25)).toBe(1);
    expect(pageCount(null, 25)).toBe(1);
    expect(pageCount(25, 25)).toBe(1);
    expect(pageCount(26, 25)).toBe(2);
  });
});
