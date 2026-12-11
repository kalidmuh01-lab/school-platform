"use server";

import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/session";
import { lessonError, parseLesson } from "@/lib/timetable";
import { UUID } from "@/lib/validate";

// Step 3.4: the school admin edits a class timetable. The school always comes from the domain,
// never from the form; the user's own session is used, so RLS (admin + MFA), the composite
// foreign keys (class, term, period, subject and teacher in the same school) and the
// archived-year trigger decide every write. The audit trigger logs each change.

async function adminCtx() {
  const ctx = await requireAccess();
  if (ctx.tenant.kind !== "school" || !ctx.roles.includes("school_admin")) redirect("/dashboard");
  return { ...ctx, tenant: ctx.tenant };
}

function back(classId: string, termId: string | null, q: string): never {
  redirect(`/classes/${classId}/timetable?${termId ? `term=${termId}&` : ""}${q}`);
}

export async function addLesson(f: FormData): Promise<void> {
  const { supabase, tenant } = await adminCtx();
  const rawClass = String(f.get("classId") ?? "");
  if (!UUID.test(rawClass)) redirect("/classes");
  const rawTerm = String(f.get("termId") ?? "");
  const lesson = parseLesson(f);
  if (!lesson) back(rawClass, UUID.test(rawTerm) ? rawTerm : null, "error=invalid_input");
  const { error } = await supabase.from("timetable_entries").insert({
    school_id: tenant.schoolId,
    class_id: lesson.classId,
    term_id: lesson.termId,
    weekday: lesson.weekday,
    period_id: lesson.periodId,
    subject_id: lesson.subjectId,
    teacher_membership_id: lesson.teacherId,
    room: lesson.room,
  });
  const code = lessonError(error);
  back(lesson.classId, lesson.termId, code ? `error=${code}` : "ok=1");
}

export async function removeLesson(f: FormData): Promise<void> {
  const { supabase, tenant } = await adminCtx();
  const classId = String(f.get("classId") ?? "");
  const termId = String(f.get("termId") ?? "");
  const entryId = String(f.get("entryId") ?? "");
  if (!UUID.test(classId)) redirect("/classes");
  if (!UUID.test(entryId) || !UUID.test(termId)) back(classId, null, "error=invalid_input");
  const { data, error } = await supabase.from("timetable_entries").delete()
    .eq("id", entryId).eq("school_id", tenant.schoolId).eq("class_id", classId).select("id");
  const code = lessonError(error) ?? (data?.length ? null : "forbidden");
  back(classId, termId, code ? `error=${code}` : "ok=1");
}
