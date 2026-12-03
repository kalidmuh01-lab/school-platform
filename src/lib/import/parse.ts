import Papa from "papaparse";
import ExcelJS from "exceljs";

export const MAX_BYTES = 5 * 1024 * 1024;
export const MAX_ROWS = 5000;

export type Parsed = { ok: true; headers: string[]; rows: string[][] } | { ok: false; error: string };

/** One cell as plain text. Formulas are never evaluated: a formula cell becomes its formula text. */
function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("formula" in v || "sharedFormula" in v) return String((v as { formula?: string; sharedFormula?: string }).formula ?? (v as { sharedFormula?: string }).sharedFormula ?? "");
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("text" in v) return String(v.text);
    if ("error" in v) return "";
    return "";
  }
  return String(v);
}

const blank = (r: string[]) => r.every((c) => c.trim() === "");

/** Reads an uploaded .csv or .xlsx (first sheet) into headers and text rows. Nothing is stored. */
export async function parseUpload(file: File): Promise<Parsed> {
  const name = file.name.toLowerCase();
  const kind = name.endsWith(".csv") ? "csv" : name.endsWith(".xlsx") ? "xlsx" : null;
  if (!kind) return { ok: false, error: "import.errType" };
  if (file.size > MAX_BYTES) return { ok: false, error: "import.errSize" };
  if (file.size === 0) return { ok: false, error: "import.errEmpty" };

  let table: string[][];
  try {
    if (kind === "csv") {
      const text = (await file.text()).replace(/^﻿/, "");
      const res = Papa.parse<string[]>(text, { skipEmptyLines: true });
      table = res.data.map((r) => r.map((c) => String(c ?? "")));
    } else {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await file.arrayBuffer());
      const ws = wb.worksheets[0];
      table = [];
      if (ws) {
        ws.eachRow({ includeEmpty: false }, (row) => {
          const out: string[] = [];
          for (let c = 1; c <= ws.columnCount; c++) out.push(cellText(row.getCell(c).value));
          table.push(out);
        });
      }
    }
  } catch {
    return { ok: false, error: "import.errRead" };
  }

  table = table.filter((r) => !blank(r));
  if (table.length === 0) return { ok: false, error: "import.errEmpty" };
  const headers = table[0]!;
  const rows = table.slice(1);
  if (rows.length > MAX_ROWS) return { ok: false, error: "import.errRows" };
  return { ok: true, headers: headers.map((h) => h.trim()), rows };
}
