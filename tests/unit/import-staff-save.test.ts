import { describe, expect, it } from "vitest";
import { saveStaff, type InviteFn } from "@/lib/import/staff-save";
import type { StaffInput } from "@/lib/import/staff";

const p = (email: string, children: string[] = []): StaffInput => ({ email, role: "parent", full_name: "P", children });
const t = (email: string): StaffInput => ({ email, role: "teacher", full_name: "T", children: [] });

/** Fake db: students in school-1 (and one in school-2), records guardian inserts. */
function fakeDb(opts: { failInsert?: boolean } = {}) {
  const students = [
    { id: "s1", school_id: "school-1", admission_number: "A1" },
    { id: "s2", school_id: "school-1", admission_number: "A2" },
    { id: "x9", school_id: "school-2", admission_number: "B9" },
  ];
  const inserts: Record<string, unknown>[][] = [];
  const client = {
    from(table: string) {
      if (table === "students") {
        return {
          select() {
            return {
              eq(col: string, school: string) {
                expect(col).toBe("school_id");
                return {
                  in(_c: string, adms: string[]) {
                    return Promise.resolve({
                      data: students.filter((s) => s.school_id === school && adms.includes(s.admission_number))
                        .map(({ id, admission_number }) => ({ id, admission_number })),
                      error: null,
                    });
                  },
                };
              },
            };
          },
        };
      }
      expect(table).toBe("student_guardians");
      return {
        insert(rows: Record<string, unknown>[]) {
          inserts.push(rows);
          return Promise.resolve({ error: opts.failInsert ? { code: "42501" } : null });
        },
      };
    },
  };
  return { client, inserts };
}

function fakeInvite(results: Record<string, Awaited<ReturnType<InviteFn>>>) {
  const calls: { email: string; role: string; schoolId: string }[] = [];
  const fn: InviteFn = async (input) => {
    calls.push({ email: input.email, role: input.role, schoolId: input.schoolId });
    return results[input.email] ?? { ok: true, membershipId: `m-${input.email}` };
  };
  return { fn, calls };
}

describe("saveStaff", () => {
  it("invites teachers and parents with the domain's school and links children of new parents", async () => {
    const db = fakeDb();
    const inv = fakeInvite({});
    const res = await saveStaff(db.client as never, "school-1", [t("t@x.io"), p("p@x.io", ["A1", "A2"])], inv.fn, "https://a/accept");
    expect(inv.calls).toEqual([
      { email: "t@x.io", role: "teacher", schoolId: "school-1" },
      { email: "p@x.io", role: "parent", schoolId: "school-1" },
    ]);
    expect(db.inserts).toEqual([[
      { school_id: "school-1", student_id: "s1", parent_membership_id: "m-p@x.io" },
      { school_id: "school-1", student_id: "s2", parent_membership_id: "m-p@x.io" },
    ]]);
    expect(res).toMatchObject({ invited: 2, alreadyInvited: 0, linked: 2, errors: [] });
  });

  it("never links another school's admission number: row error, other children still linked", async () => {
    const db = fakeDb();
    const inv = fakeInvite({});
    const res = await saveStaff(db.client as never, "school-1", [p("p@x.io", ["A1", "B9"])], inv.fn, "r");
    expect(db.inserts.flat().map((r) => r.student_id)).toEqual(["s1"]);
    expect(res.linked).toBe(1);
    expect(res.errors).toEqual([{ index: 0, reason: "import.rowUnknownChild", detail: "B9" }]);
  });

  it("passes each row's full name to the invite (UI-REVIEW-2 item 1)", async () => {
    const db = fakeDb();
    const names: (string | undefined)[] = [];
    const fn: InviteFn = async (input) => { names.push(input.fullName); return { ok: true, membershipId: "m" }; };
    const rows = [{ ...t("t@x.io"), full_name: "Grace Wanjiru" }, { ...p("p@x.io", ["A1"]), full_name: "Kemi Otieno" }];
    await saveStaff(db.client as never, "school-1", rows, fn, "r");
    expect(names).toEqual(["Grace Wanjiru", "Kemi Otieno"]);
  });

  it("an unknown child is checked before the invite: nobody is invited for a bad row", async () => {
    const db = fakeDb();
    const inv = fakeInvite({});
    const res = await saveStaff(db.client as never, "school-1", [p("p@x.io", ["ZZ"])], inv.fn, "r");
    expect(inv.calls).toEqual([]);
    expect(res.invited).toBe(0);
    expect(res.errors[0]).toMatchObject({ index: 0, reason: "import.rowUnknownChild" });
  });

  it("already_member is reported as already invited, not a failure, and links nothing", async () => {
    const db = fakeDb();
    const inv = fakeInvite({ "p@x.io": { ok: false, error: "already_member" } });
    const res = await saveStaff(db.client as never, "school-1", [p("p@x.io", ["A1"])], inv.fn, "r");
    expect(res).toMatchObject({ invited: 0, alreadyInvited: 1, linked: 0, errors: [] });
    expect(db.inserts).toEqual([]);
  });

  it("an invite failure is a row error and the import goes on", async () => {
    const db = fakeDb();
    const inv = fakeInvite({ "a@x.io": { ok: false, error: "forbidden" } });
    const res = await saveStaff(db.client as never, "school-1", [t("a@x.io"), t("b@x.io")], inv.fn, "r");
    expect(res.invited).toBe(1);
    expect(res.errors).toEqual([{ index: 0, reason: "import.rowInviteFailed", detail: "forbidden" }]);
  });

  it("a refused guardian insert is reported, never hidden", async () => {
    const db = fakeDb({ failInsert: true });
    const inv = fakeInvite({});
    const res = await saveStaff(db.client as never, "school-1", [p("p@x.io", ["A1"])], inv.fn, "r");
    expect(res.invited).toBe(1);
    expect(res.linked).toBe(0);
    expect(res.errors).toEqual([{ index: 0, reason: "import.rowLinkFailed" }]);
  });

  it("refuses more than MAX_INVITES rows", async () => {
    const db = fakeDb();
    const inv = fakeInvite({});
    const rows = Array.from({ length: 201 }, (_, i) => t(`t${i}@x.io`));
    await expect(saveStaff(db.client as never, "school-1", rows, inv.fn, "r")).rejects.toThrow("import.errTooManyInvites");
    expect(inv.calls).toEqual([]);
  });
});
