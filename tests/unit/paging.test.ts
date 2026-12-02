import { describe, expect, it } from "vitest";
import { cutList, fetchAll, pageCount, pageParam, pageRange } from "@/lib/paging";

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

describe("cutList", () => {
  it("keeps all rows and says not cut when at or under the limit", () => {
    expect(cutList([1, 2, 3], 3)).toEqual({ rows: [1, 2, 3], cut: false });
    expect(cutList(null, 3)).toEqual({ rows: [], cut: false });
  });
  it("drops the extra probe row and says cut when over the limit", () => {
    expect(cutList([1, 2, 3, 4], 3)).toEqual({ rows: [1, 2, 3], cut: true });
  });
});

describe("fetchAll", () => {
  const source = Array.from({ length: 2500 }, (_, i) => i);
  const pager = (calls: Array<[number, number]>) => async (from: number, to: number) => {
    calls.push([from, to]);
    return { data: source.slice(from, to + 1), error: null };
  };
  it("reads every page until a short page", async () => {
    const calls: Array<[number, number]> = [];
    const r = await fetchAll(pager(calls), 1000, 10_000);
    expect(r.rows).toHaveLength(2500);
    expect(r.cut).toBe(false);
    expect(calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });
  it("stops at the cap and says cut instead of dropping rows silently", async () => {
    const r = await fetchAll(pager([]), 1000, 2000);
    expect(r.rows).toHaveLength(2000);
    expect(r.cut).toBe(true);
  });
  it("returns the error and no rows when a page fails", async () => {
    const r = await fetchAll(async () => ({ data: null, error: { code: "42501" } }), 1000, 10_000);
    expect(r.rows).toEqual([]);
    expect(r.error).toEqual({ code: "42501" });
  });
});
