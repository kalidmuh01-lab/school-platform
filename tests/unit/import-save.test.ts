import { describe, expect, it } from "vitest";
import { BATCH, saveStudents } from "@/lib/import/save";
import type { StudentInput } from "@/lib/validate";

const st = (n: number): StudentInput => ({ admission_number: `A${n}`, first_name: "F", last_name: "L", date_of_birth: null, gender: null });

const ALL = { admission_number: 0, first_name: 1, last_name: 2, date_of_birth: 3, gender: 4 };

function fakeDb(existing: string[], failOnBatch = -1) {
  const calls: { upserts: { rows: Record<string, unknown>[]; onConflict: string }[]; selects: number } = { upserts: [], selects: 0 };
  const client = {
    from(table: string) {
      expect(table).toBe("students");
      return {
        select() {
          return {
            eq(col: string, v: string) {
              expect(col).toBe("school_id");
              expect(v).toBe("school-1");
              return {
                in(_c: string, adms: string[]) {
                  calls.selects++;
                  return Promise.resolve({ data: adms.filter((a) => existing.includes(a)).map((a) => ({ admission_number: a })), error: null });
                },
              };
            },
          };
        },
        upsert(rows: Record<string, unknown>[], opts: { onConflict: string }) {
          const i = calls.upserts.length;
          calls.upserts.push({ rows, onConflict: opts.onConflict });
          return Promise.resolve({ error: i === failOnBatch ? { code: "42501", message: "rls" } : null });
        },
      };
    },
  };
  return { client, calls };
}

describe("saveStudents", () => {
  it("upserts in batches of 500 with school_id from the domain and counts new vs updated", async () => {
    const rows = Array.from({ length: 1200 }, (_, i) => st(i));
    const { client, calls } = fakeDb(["A0", "A700"]);
    const r = await saveStudents(client as never, "school-1", rows, ALL);
    expect(BATCH).toBe(500);
    expect(calls.upserts.map((u) => u.rows.length)).toEqual([500, 500, 200]);
    expect(calls.upserts.every((u) => u.onConflict === "school_id,admission_number")).toBe(true);
    expect(calls.upserts.every((u) => u.rows.every((x) => x.school_id === "school-1" && !("id" in x)))).toBe(true);
    expect(r).toEqual({ created: 1198, updated: 2, savedRows: 1200, failedFrom: null, error: null });
  });
  it("stops at the first failing batch and says which rows were not saved, no retry", async () => {
    const rows = Array.from({ length: 1200 }, (_, i) => st(i));
    const { client, calls } = fakeDb([], 1);
    const r = await saveStudents(client as never, "school-1", rows, ALL);
    expect(calls.upserts.length).toBe(2);
    expect(r).toEqual({ created: 500, updated: 0, savedRows: 500, failedFrom: 500, error: "import.errSave" });
  });
  it("R12: unmapped date of birth and gender are never sent, so a re-import keeps them", async () => {
    const rows = [st(1), st(2)];
    const { client, calls } = fakeDb(["A1"]);
    await saveStudents(client as never, "school-1", rows, { admission_number: 0, first_name: 1, last_name: 2 });
    for (const x of calls.upserts[0]!.rows) {
      expect(Object.keys(x).sort()).toEqual(["admission_number", "first_name", "last_name", "school_id"]);
    }
  });
  it("R12: only the mapped optional field is sent, with the same keys on every row", async () => {
    const rows = [{ ...st(1), date_of_birth: "2015-03-04" }, st(2)];
    const { client, calls } = fakeDb([]);
    await saveStudents(client as never, "school-1", rows, { admission_number: 0, first_name: 1, last_name: 2, date_of_birth: 3 });
    const keys = calls.upserts[0]!.rows.map((x) => Object.keys(x).sort().join(","));
    expect(new Set(keys).size).toBe(1);
    expect(keys[0]).toBe("admission_number,date_of_birth,first_name,last_name,school_id");
    expect(calls.upserts[0]!.rows[0]!.date_of_birth).toBe("2015-03-04");
  });
});
