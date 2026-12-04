import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "@/lib/csv";

describe("csv", () => {
  it("quotes commas, quotes and new lines", () => {
    expect(csvCell('say "hi", ok')).toBe('"say ""hi"", ok"');
    expect(csvCell("a\nb")).toBe('"a\nb"');
    expect(csvCell(null)).toBe("");
  });
  it("blocks formula injection", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvCell("-2+3+cmd|' /C calc'!A0")).toBe("'-2+3+cmd|' /C calc'!A0");
    expect(csvCell("-1e3")).toBe("'-1e3");
  });
  it("keeps plain negative numbers as numbers so spreadsheet sums include them", () => {
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell("-24.70")).toBe("-24.70");
    expect(csvCell(-0.5)).toBe("-0.5");
  });
  it("builds rows in column order", () => {
    expect(toCsv(["a", "b"], [{ b: 2, a: 1 }])).toBe("a,b\r\n1,2\r\n");
  });
});
