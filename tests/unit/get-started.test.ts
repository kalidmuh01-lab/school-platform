import { describe, expect, it } from "vitest";
import { getStartedSteps, loadGetStartedCounts, type SetupCounts } from "@/lib/get-started";

const empty: SetupCounts = { gradeLevels: 0, years: 0, terms: 0, students: 0, staff: 0, classes: 0, enrollments: 0 };

describe("getStartedSteps", () => {
  it("a new school with no data has all four steps open", () => {
    const r = getStartedSteps(empty);
    expect(r.steps.map((s) => s.key)).toEqual(["settings", "students", "staff", "classes"]);
    expect(r.steps.every((s) => !s.done)).toBe(true);
    expect(r.allDone).toBe(false);
    expect(r.doneCount).toBe(0);
  });
  it("settings need levels, a year and a term", () => {
    expect(getStartedSteps({ ...empty, gradeLevels: 3, years: 1 }).steps[0]!.done).toBe(false);
    expect(getStartedSteps({ ...empty, gradeLevels: 3, years: 1, terms: 3 }).steps[0]!.done).toBe(true);
  });
  it("students step is done after an import (students > 0)", () => {
    const r = getStartedSteps({ ...empty, students: 1 });
    expect(r.steps.find((s) => s.key === "students")!.done).toBe(true);
    expect(r.doneCount).toBe(1);
  });
  it("classes step needs a class with students", () => {
    expect(getStartedSteps({ ...empty, classes: 2 }).steps[3]!.done).toBe(false);
    expect(getStartedSteps({ ...empty, classes: 2, enrollments: 1 }).steps[3]!.done).toBe(true);
  });
  it("all done hides the card", () => {
    const r = getStartedSteps({ gradeLevels: 1, years: 1, terms: 1, students: 1, staff: 1, classes: 1, enrollments: 1 });
    expect(r.allDone).toBe(true);
    expect(r.doneCount).toBe(4);
  });
  it("each step links to the page that does it", () => {
    expect(getStartedSteps(empty).steps.map((s) => s.href)).toEqual(["/settings", "/import", "/import?tab=staff", "/classes"]);
  });
});

describe("loadGetStartedCounts", () => {
  it("counts only the domain's school, head-only, and treats errors as zero", async () => {
    const calls: { table: string; filters: [string, unknown][]; head: boolean }[] = [];
    const supabase = {
      from(table: string) {
        const call = { table, filters: [] as [string, unknown][], head: false };
        calls.push(call);
        const q = {
          select(_c: string, o: { count: string; head: boolean }) { call.head = o.head; return q; },
          eq(col: string, v: unknown) { call.filters.push([col, v]); return q; },
          in(col: string, v: unknown) { call.filters.push([col, v]); return q; },
          then(res: (x: { count: number | null; error: unknown }) => void) {
            res(table === "terms" ? { count: null, error: { message: "x" } } : { count: 2, error: null });
          },
        };
        return q;
      },
    };
    const c = await loadGetStartedCounts(supabase as never, "school-1");
    expect(c).toEqual({ gradeLevels: 2, years: 2, terms: 0, students: 2, staff: 2, classes: 2, enrollments: 2 });
    expect(calls).toHaveLength(7);
    for (const call of calls) {
      expect(call.head).toBe(true);
      expect(call.filters).toContainEqual(["school_id", "school-1"]);
    }
    expect(calls.find((x) => x.table === "memberships")!.filters).toContainEqual(["role", ["teacher", "parent"]]);
  });
});
