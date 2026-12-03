// "Get started" card for a school admin (docs/spec-import.md PR C).
// Every step is checked from real data on each page load, never from a stored flag.
import type { SessionContext } from "@/lib/session";

export type SetupCounts = {
  gradeLevels: number;
  years: number;
  terms: number;
  students: number;
  staff: number; // teacher and parent memberships, invited ones included
  classes: number;
  enrollments: number;
};

export type StepKey = "settings" | "students" | "staff" | "classes";
export type Step = { key: StepKey; href: string; done: boolean };

export function getStartedSteps(c: SetupCounts) {
  const steps: Step[] = [
    // A school template creates the program with its grade levels; years and terms are added in settings.
    { key: "settings", href: "/settings", done: c.gradeLevels > 0 && c.years > 0 && c.terms > 0 },
    { key: "students", href: "/import", done: c.students > 0 },
    { key: "staff", href: "/import?tab=staff", done: c.staff > 0 },
    { key: "classes", href: "/classes", done: c.classes > 0 && c.enrollments > 0 },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  return { steps, doneCount, allDone: doneCount === steps.length };
}

type Client = SessionContext["supabase"];
type CountTable = "grade_levels" | "academic_years" | "terms" | "students" | "memberships" | "classes" | "enrollments";

/** Head-only counts under the admin's own session (RLS decides), always filtered to the domain's school. */
export async function loadGetStartedCounts(supabase: Client, schoolId: string): Promise<SetupCounts> {
  const count = (table: CountTable) => supabase.from(table).select("id", { count: "exact", head: true }).eq("school_id", schoolId);
  const n = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
    const { count: c, error } = await q;
    return error ? 0 : (c ?? 0);
  };
  const [gradeLevels, years, terms, students, staff, classes, enrollments] = await Promise.all([
    n(count("grade_levels")),
    n(count("academic_years")),
    n(count("terms")),
    n(count("students")),
    n(count("memberships").in("role", ["teacher", "parent"])),
    n(count("classes")),
    n(count("enrollments")),
  ]);
  return { gradeLevels, years, terms, students, staff, classes, enrollments };
}
