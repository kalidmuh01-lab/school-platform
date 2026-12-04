import { describe, expect, it } from "vitest";
import { checkStudentRows, cleanCell } from "@/lib/import/rows";

const map = { admission_number: 0, first_name: 1, last_name: 2, date_of_birth: 3, gender: 4 };

describe("cleanCell", () => {
  it("strips leading formula characters and tabs", () => {
    expect(cleanCell("=HYPERLINK(\"x\")")).toBe("HYPERLINK(\"x\")");
    expect(cleanCell("+-@=Ali")).toBe("Ali");
    expect(cleanCell("\t=cmd")).toBe("cmd");
    expect(cleanCell("  Amina \t")).toBe("Amina");
    expect(cleanCell("Mary-Jane")).toBe("Mary-Jane");
  });
});

describe("checkStudentRows", () => {
  it("accepts valid rows with the same rules as the form", () => {
    const r = checkStudentRows([["A1", "Amina", "Otieno", "2015-03-04", "female"], ["A2", "Ali", "Hassan", "", ""]], map);
    expect(r.errors).toEqual([]);
    expect(r.ok).toEqual([
      { admission_number: "A1", first_name: "Amina", last_name: "Otieno", date_of_birth: "2015-03-04", gender: "female" },
      { admission_number: "A2", first_name: "Ali", last_name: "Hassan", date_of_birth: null, gender: null },
    ]);
  });
  it("accepts Somali and short gender words", () => {
    const r = checkStudentRows([
      ["A1", "a", "b", "", "Dheddig"], ["A2", "a", "b", "", "Lab"], ["A3", "a", "b", "", "f"], ["A4", "a", "b", "", "M"],
      ["A5", "a", "b", "", "gabar"], ["A6", "a", "b", "", "wiil"],
    ], map);
    expect(r.ok.map((s) => s.gender)).toEqual(["female", "male", "female", "male", "female", "male"]);
  });
  it("no longer accepts Swahili gender words", () => {
    const r = checkStudentRows([["A1", "a", "b", "", "Mwanamke"], ["A2", "a", "b", "", "mvulana"]], map);
    expect(r.ok).toEqual([]);
    expect(r.errors.length).toBe(2);
  });
  it("reports bad rows with a 1-based file row number (header is row 1)", () => {
    const r = checkStudentRows([
      ["A1", "Amina", "Otieno", "", ""],
      ["", "No", "Adm", "", ""],
      ["A3", "x".repeat(101), "Long", "", ""],
      ["A4", "Bad", "Date", "04/03/2015", ""],
      ["A5", "Bad", "Gender", "", "other"],
    ], map);
    expect(r.ok.map((s) => s.admission_number)).toEqual(["A1"]);
    expect(r.errors).toEqual([
      { row: 3, reason: "import.rowRequired" },
      { row: 4, reason: "import.rowTooLong" },
      { row: 5, reason: "import.rowDate" },
      { row: 6, reason: "import.rowGender" },
    ]);
  });
  it("rejects impossible dates", () => {
    expect(checkStudentRows([["A1", "a", "b", "2015-02-30", ""]], map).errors).toEqual([{ row: 2, reason: "import.rowDate" }]);
  });
  it("flags duplicate admission numbers inside the file (case insensitive), keeps the first", () => {
    const r = checkStudentRows([["A1", "a", "b", "", ""], ["a1", "c", "d", "", ""]], map);
    expect(r.ok.length).toBe(1);
    expect(r.errors).toEqual([{ row: 3, reason: "import.rowDuplicate" }]);
  });
  it("strips formula characters before checking", () => {
    const r = checkStudentRows([["=A1", "@Amina", "+Otieno", "", ""]], map);
    expect(r.ok[0]).toMatchObject({ admission_number: "A1", first_name: "Amina", last_name: "Otieno" });
  });
  it("needs admission number, first and last name mapped", () => {
    expect(() => checkStudentRows([["A1"]], { admission_number: 0 })).toThrow("import.errMapping");
  });
  it("never returns a school_id or id, even when the file has them", () => {
    const r = checkStudentRows([["A1", "a", "b", "", "", "other-school-uuid"]], { ...map, school_id: 5 } as never);
    expect(Object.keys(r.ok[0]!).sort()).toEqual(["admission_number", "date_of_birth", "first_name", "gender", "last_name"]);
  });
});
