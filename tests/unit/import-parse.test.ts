import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { unzipSync, zipSync } from "fflate";
import { MAX_BYTES, MAX_ROWS, MAX_UNZIPPED_BYTES, parseUpload, zipUnpackedSize } from "@/lib/import/parse";

const csvFile = (text: string, name = "s.csv") => new File([text], name, { type: "text/csv" });

async function xlsxFile(rows: unknown[][], extraSheet = false): Promise<File> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Students");
  rows.forEach((r) => ws.addRow(r));
  if (extraSheet) wb.addWorksheet("Other").addRow(["ignored"]);
  const buf = await wb.xlsx.writeBuffer();
  return new File([buf], "s.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

describe("parseUpload", () => {
  it("reads csv headers and rows as text", async () => {
    const r = await parseUpload(csvFile("Adm,First name\nA1,Amina\nA2,\"Ali, Jr\"\n"));
    expect(r).toEqual({ ok: true, headers: ["Adm", "First name"], rows: [["A1", "Amina"], ["A2", "Ali, Jr"]] });
  });
  it("skips empty lines", async () => {
    const r = await parseUpload(csvFile("a,b\n\n1,2\n,\n"));
    expect(r.ok && r.rows).toEqual([["1", "2"]]);
  });
  it("reads the first xlsx sheet only, values as text, no formulas evaluated", async () => {
    const f = await xlsxFile([["Adm", "Name", "Born"], ["A1", "Amina", new Date("2015-03-04")], ["A2", { formula: "1+1", result: 2 }, 7]], true);
    const r = await parseUpload(f);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.headers).toEqual(["Adm", "Name", "Born"]);
    expect(r.rows[0]).toEqual(["A1", "Amina", "2015-03-04"]);
    expect(r.rows[1]?.[1]).not.toBe("2");
    expect(r.rows[1]?.[2]).toBe("7");
    expect(r.rows.length).toBe(2);
  });
  it("rejects other file types", async () => {
    expect(await parseUpload(new File(["x"], "s.pdf", { type: "application/pdf" }))).toEqual({ ok: false, error: "import.errType" });
    expect(await parseUpload(new File(["x"], "s.xls"))).toEqual({ ok: false, error: "import.errType" });
  });
  it("rejects files over 5 MB", async () => {
    const big = new File([new Uint8Array(MAX_BYTES + 1)], "s.csv");
    expect(await parseUpload(big)).toEqual({ ok: false, error: "import.errSize" });
  });
  it("rejects more than 5,000 rows", async () => {
    const text = "a\n" + Array.from({ length: MAX_ROWS + 1 }, (_, i) => `r${i}`).join("\n");
    expect(await parseUpload(csvFile(text))).toEqual({ ok: false, error: "import.errRows" });
    const okText = "a\n" + Array.from({ length: MAX_ROWS }, (_, i) => `r${i}`).join("\n");
    expect((await parseUpload(csvFile(okText))).ok).toBe(true);
  });
  it("rejects an empty file", async () => {
    expect(await parseUpload(csvFile(""))).toEqual({ ok: false, error: "import.errEmpty" });
  });
  it("rejects a broken xlsx", async () => {
    expect(await parseUpload(new File(["not a zip"], "s.xlsx"))).toEqual({ ok: false, error: "import.errRead" });
  });
});

describe("R13: zip bomb guard", () => {
  async function bomb(padBytes: number): Promise<File> {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("Students").addRow(["Adm", "Name"]);
    const parts = unzipSync(new Uint8Array(await wb.xlsx.writeBuffer()));
    // Highly compressed: many MB of the same byte inside the sheet folder packs to a few KB.
    parts["xl/worksheets/padding.xml"] = new Uint8Array(padBytes).fill(32);
    const zipped = zipSync(parts, { level: 9 });
    return new File([zipped], "bomb.xlsx");
  }
  it("rejects a small xlsx that unzips to more than the limit, before reading it", async () => {
    const f = await bomb(MAX_UNZIPPED_BYTES + 1024 * 1024);
    expect(f.size).toBeLessThan(MAX_BYTES / 10);
    expect(await parseUpload(f)).toEqual({ ok: false, error: "import.errUnzipped" });
  });
  it("still reads a normal xlsx", async () => {
    const f = await xlsxFile([["Adm"], ["A1"]]);
    const size = zipUnpackedSize(new Uint8Array(await f.arrayBuffer()));
    expect(size).toBeGreaterThan(0);
    expect(size!).toBeLessThan(MAX_UNZIPPED_BYTES);
    expect((await parseUpload(f)).ok).toBe(true);
  });
  it("counts the declared sizes of every entry and refuses a broken directory", () => {
    expect(zipUnpackedSize(new TextEncoder().encode("not a zip"))).toBeNull();
    const z = zipSync({ a: new Uint8Array(1000), b: new Uint8Array(234) });
    expect(zipUnpackedSize(z)).toBe(1234);
  });
});
