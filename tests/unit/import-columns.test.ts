import { describe, expect, it } from "vitest";
import { guessColumns } from "@/lib/import/columns";

describe("guessColumns", () => {
  it("maps English headers, case and space insensitive", () => {
    expect(guessColumns(["Admission No", " FIRST  name ", "Last Name", "Date of birth", "Gender"])).toEqual({
      admission_number: 0, first_name: 1, last_name: 2, date_of_birth: 3, gender: 4,
    });
    expect(guessColumns(["adm", "surname"])).toEqual({ admission_number: 0, last_name: 1 });
  });
  it("maps Somali headers (the labels in so.json)", () => {
    expect(guessColumns(["Lambarka diiwaangelinta", "Magaca hore", "Magaca dambe", "Taariikhda dhalashada", "Jinsiga"])).toEqual({
      admission_number: 0, first_name: 1, last_name: 2, date_of_birth: 3, gender: 4,
    });
    expect(guessColumns(["Lambarka", "Magaca", "Jinsi"])).toEqual({ admission_number: 0, first_name: 1, gender: 2 });
  });
  it("no longer maps Swahili headers (owner: English and Somali only)", () => {
    expect(guessColumns(["Namba ya usajili", "Jina la kwanza", "Jina la ukoo", "Tarehe ya kuzaliwa", "Jinsia"])).toEqual({});
  });
  it("ignores unknown headers and any school_id or id column", () => {
    expect(guessColumns(["school_id", "id", "favourite colour", "adm"])).toEqual({ admission_number: 3 });
  });
  it("uses the first matching column only", () => {
    expect(guessColumns(["adm", "admission number"])).toEqual({ admission_number: 0 });
  });
});
