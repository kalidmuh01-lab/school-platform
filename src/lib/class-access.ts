import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;
export type MyAssignment = { class_id: string; subject_id: string | null; access: "edit" | "view" };

/**
 * The signed-in teacher's own assignments in this school (read with their session, RLS applies).
 * Display only: it hides buttons the user cannot use. The database still decides every write.
 */
export async function myAssignments(supabase: Client, schoolId: string, userId: string, classIds?: string[]): Promise<MyAssignment[]> {
  const { data: mine } = await supabase.from("memberships").select("id")
    .eq("school_id", schoolId).eq("user_id", userId).eq("role", "teacher").eq("status", "active");
  const ids = (mine ?? []).map((m) => m.id);
  if (!ids.length || (classIds && !classIds.length)) return [];
  let q = supabase.from("teacher_assignments").select("class_id, subject_id, access")
    .eq("school_id", schoolId).in("membership_id", ids);
  if (classIds) q = q.in("class_id", classIds);
  const { data } = await q.limit(1000);
  return (data ?? []) as MyAssignment[];
}

/** True when one of the assignments lets the teacher edit (the whole class, or this subject when given). */
export function canEdit(assignments: readonly MyAssignment[], classId: string, subjectId?: string | null): boolean {
  return assignments.some((a) => a.class_id === classId && a.access === "edit"
    && (subjectId === undefined || a.subject_id === null || a.subject_id === subjectId));
}

/** Splits a list into chunks (keeps `.in()` filters short). */
export function chunks<T>(list: readonly T[], size = 100): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
