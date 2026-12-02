import { describe, expect, it } from "vitest";
import { parseStudentForm, searchTerm } from "@/lib/validate";

const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

describe("parseStudentForm", () => {
  it("accepts a valid student and ignores a school_id field", () => {
    const r = parseStudentForm(form({ admission_number: " A1 ", first_name: "Achieng", last_name: "Otieno", school_id: "evil", gender: "female" }));
    expect(r).toEqual({ admission_number: "A1", first_name: "Achieng", last_name: "Otieno", date_of_birth: null, gender: "female" });
    expect(r).not.toHaveProperty("school_id");
  });
  it("rejects missing, too long or malformed fields", () => {
    expect(parseStudentForm(form({ admission_number: "", first_name: "a", last_name: "b" }))).toBeNull();
    expect(parseStudentForm(form({ admission_number: "x".repeat(33), first_name: "a", last_name: "b" }))).toBeNull();
    expect(parseStudentForm(form({ admission_number: "A", first_name: "a", last_name: "b", date_of_birth: "1/2/2015" }))).toBeNull();
    expect(parseStudentForm(form({ admission_number: "A", first_name: "a", last_name: "b", gender: "x" }))).toBeNull();
  });
});

describe("searchTerm", () => {
  it("strips filter syntax and wildcards", () => {
    expect(searchTerm("Ach%")).toBe("Ach");
    expect(searchTerm("a,school_id.eq.x")).toBe("a school id eq x");
    expect(searchTerm("   ")).toBeNull();
    expect(searchTerm(undefined)).toBeNull();
  });
});
