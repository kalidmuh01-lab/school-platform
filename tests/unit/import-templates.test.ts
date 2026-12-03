import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseUpload } from "@/lib/import/parse";
import { guessColumns } from "@/lib/import/columns";
import { checkStudentRows } from "@/lib/import/rows";

describe("student templates", () => {
  for (const lang of ["en", "sw"]) {
    it(`${lang}: every header is recognised and the example rows are valid`, async () => {
      const buf = readFileSync(`public/templates/students-${lang}.xlsx`);
      const r = await parseUpload(new File([buf], `students-${lang}.xlsx`));
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      const m = guessColumns(r.headers);
      expect(Object.keys(m).sort()).toEqual(["admission_number", "date_of_birth", "first_name", "gender", "last_name"]);
      const c = checkStudentRows(r.rows, m);
      expect(c.errors).toEqual([]);
      expect(c.ok.length).toBe(2);
    });
  }
});
