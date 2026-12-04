import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { checkStaffRows, guessStaffColumns, MAX_INVITES } from "@/lib/import/staff";
import { parseUpload } from "@/lib/import/parse";

// Import PR B (docs/spec-import.md): email, role (teacher|parent), full name, optional children.
const map = { email: 0, role: 1, full_name: 2, children: 3 };

describe("checkStaffRows", () => {
  it("accepts teachers and parents, splits children on ';'", () => {
    const r = checkStaffRows(
      [
        ["Grace@Example.TEST", "teacher", "Grace T", ""],
        ["kemi@example.test", "Waalid", "Kemi P", "A1; A2 ;"],
      ],
      map,
    );
    expect(r.errors).toEqual([]);
    expect(r.ok).toEqual([
      { email: "grace@example.test", role: "teacher", full_name: "Grace T", children: [] },
      { email: "kemi@example.test", role: "parent", full_name: "Kemi P", children: ["A1", "A2"] },
    ]);
  });

  it("knows Somali role names", () => {
    const r = checkStaffRows([
      ["a@example.test", "Macallin", "A", ""], ["b@example.test", "waalid", "B", ""],
      ["c@example.test", "macallimad", "C", ""], ["d@example.test", "waalidka", "D", ""],
    ], map);
    expect(r.ok.map((x) => x.role)).toEqual(["teacher", "parent", "teacher", "parent"]);
  });

  it("no longer knows Swahili role names", () => {
    const r = checkStaffRows([["a@example.test", "mwalimu", "A", ""], ["b@example.test", "mzazi", "B", ""]], map);
    expect(r.ok).toEqual([]);
  });

  it("never allows school_admin or unknown roles", () => {
    const r = checkStaffRows([["a@example.test", "school_admin", "A", ""], ["b@example.test", "admin", "B", ""]], map);
    expect(r.ok).toEqual([]);
    expect(r.errors).toEqual([{ row: 2, reason: "import.rowRole" }, { row: 3, reason: "import.rowRole" }]);
  });

  it("checks required fields, email shape and length", () => {
    const r = checkStaffRows(
      [["", "teacher", "A", ""], ["not-an-email", "teacher", "A", ""], ["c@example.test", "teacher", "x".repeat(101), ""]],
      map,
    );
    expect(r.errors).toEqual([
      { row: 2, reason: "import.staffRowRequired" },
      { row: 3, reason: "import.rowEmail" },
      { row: 4, reason: "import.rowTooLong" },
    ]);
  });

  it("children are only allowed for parents", () => {
    const r = checkStaffRows([["a@example.test", "teacher", "A", "A1"]], map);
    expect(r.errors).toEqual([{ row: 2, reason: "import.rowChildrenTeacher" }]);
  });

  it("duplicate emails in the file are errors (case-insensitive)", () => {
    const r = checkStaffRows([["a@example.test", "teacher", "A", ""], ["A@example.test", "parent", "A", ""]], map);
    expect(r.ok).toHaveLength(1);
    expect(r.errors).toEqual([{ row: 3, reason: "import.staffRowDuplicate" }]);
  });

  it("strips formula characters from names", () => {
    const r = checkStaffRows([["a@example.test", "teacher", "=Bad", ""]], map);
    expect(r.ok[0]?.full_name).toBe("Bad");
  });

  it("refuses more than the invitation cap", () => {
    const rows = Array.from({ length: MAX_INVITES + 1 }, (_, i) => [`u${i}@example.test`, "teacher", `U ${i}`, ""]);
    expect(() => checkStaffRows(rows, map)).toThrow("import.errTooManyInvites");
    expect(MAX_INVITES).toBe(200);
  });

  it("needs email, role and full name mapped", () => {
    expect(() => checkStaffRows([], { email: 0, role: 1 })).toThrow("import.staffErrMapping");
  });
});

describe("guessStaffColumns", () => {
  it("recognises English and Somali headers, not Swahili", () => {
    expect(guessStaffColumns(["Email", "Role", "Full name", "Children"])).toEqual({ email: 0, role: 1, full_name: 2, children: 3 });
    expect(guessStaffColumns(["Iimaylka", "Doorka", "Magaca buuxa", "Carruurta"])).toEqual({ email: 0, role: 1, full_name: 2, children: 3 });
    expect(guessStaffColumns(["Iimayl", "Door", "Magaca", "Ilmaha"])).toEqual({ email: 0, role: 1, full_name: 2, children: 3 });
    expect(guessStaffColumns(["Barua pepe", "Jukumu", "Jina kamili", "Watoto"])).toEqual({});
    expect(guessStaffColumns(["school_id", "x"])).toEqual({});
  });
  for (const lang of ["en"]) {
    it(`${lang} template: every header recognised, example rows valid`, async () => {
      const buf = readFileSync(`public/templates/staff-${lang}.xlsx`);
      const r = await parseUpload(new File([buf], `staff-${lang}.xlsx`));
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      const m = guessStaffColumns(r.headers);
      expect(Object.keys(m).sort()).toEqual(["children", "email", "full_name", "role"]);
      const c = checkStaffRows(r.rows, m);
      expect(c.errors).toEqual([]);
      expect(c.ok.length).toBe(2);
    });
  }
});
