"use server";

import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/session";
import { levelForScore, levelsForClass } from "@/lib/grading";
import { UUID } from "@/lib/validate";
import { fetchAll } from "@/lib/paging";

// school_id always comes from the domain's school, never from the form. RLS decides who may write.

async function schoolCtx() {
  const ctx = await requireAccess();
  if (ctx.tenant.kind !== "school") redirect("/dashboard");
  return { ...ctx, tenant: ctx.tenant };
}

const id = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "");
  return UUID.test(v) ? v : null;
};
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const date = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "");
  return ISO_DATE.test(v) && !Number.isNaN(Date.parse(v)) ? v : null;
};
const text = (f: FormData, k: string, max: number) => {
  const v = String(f.get(k) ?? "").trim();
  return v.length >= 1 && v.length <= max ? v : null;
};

export async function createClass(formData: FormData): Promise<void> {
  const { supabase, tenant, roles } = await schoolCtx();
  if (!roles.includes("school_admin")) redirect("/classes");
  const year = id(formData, "academicYearId");
  const level = id(formData, "gradeLevelId");
  const name = text(formData, "name", 50);
  if (!year || !level || !name) redirect("/classes?error=invalid_input");
  const { data, error } = await supabase.from("classes")
    .insert({ school_id: tenant.schoolId, academic_year_id: year, grade_level_id: level, name }).select("id").single();
  if (error || !data) redirect(`/classes?error=${error?.code === "23505" ? "duplicate" : "forbidden"}`);
  redirect(`/classes/${data.id}`);
}

export async function enrollStudent(formData: FormData): Promise<void> {
  const { supabase, tenant, roles } = await schoolCtx();
  const classId = id(formData, "classId");
  const studentId = id(formData, "studentId");
  if (!classId || !studentId || !roles.includes("school_admin")) redirect("/classes?error=invalid_input");
  const { data: cls } = await supabase.from("classes").select("academic_year_id").eq("id", classId).maybeSingle();
  if (!cls) redirect("/classes?error=forbidden");
  const { error } = await supabase.from("enrollments").insert({
    school_id: tenant.schoolId, class_id: classId, student_id: studentId, academic_year_id: cls.academic_year_id,
  });
  redirect(`/classes/${classId}${error ? `?error=${error.code === "23505" ? "duplicate" : "forbidden"}` : ""}`);
}

/** Every enrolled student id of a class, read in .range() pages (R4: no silent .limit()). */
function enrolledIds(supabase: Awaited<ReturnType<typeof schoolCtx>>["supabase"], classId: string) {
  return fetchAll<{ student_id: string }>((from, to) =>
    supabase.from("enrollments").select("student_id").eq("class_id", classId).order("student_id").range(from, to));
}

const ATTENDANCE = ["present", "absent", "late", "excused"] as const;

/** Writes the attendance form for the domain's school; RLS decides who may write. */
async function writeAttendance(formData: FormData): Promise<{ classId: string | null; day: string | null; error: "invalid_input" | "list_cut" | "forbidden" | null }> {
  const { supabase, tenant, userId } = await schoolCtx();
  const classId = id(formData, "classId");
  const day = date(formData, "date");
  if (!classId || !day) return { classId, day, error: "invalid_input" };
  const { rows: enrolled, cut, error: readError } = await enrolledIds(supabase, classId);
  if (readError || cut) return { classId, day, error: cut ? "list_cut" : "forbidden" };
  const rows = enrolled.flatMap(({ student_id }) => {
    const status = String(formData.get(`s_${student_id}`) ?? "");
    return (ATTENDANCE as readonly string[]).includes(status)
      ? [{ school_id: tenant.schoolId, class_id: classId, student_id, date: day, status, recorded_by: userId }]
      : [];
  });
  const { error } = rows.length
    ? await supabase.from("attendance_records").upsert(rows, { onConflict: "student_id,class_id,date" })
    : { error: null };
  return { classId, day, error: error ? "forbidden" : null };
}

/**
 * Offline-aware save (attendance-form.tsx): returns instead of redirecting, so the page can tell
 * "saved" from "no signal" (the call itself throws) and keep the marks on the phone in that case.
 */
export async function saveAttendanceNow(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const { error } = await writeAttendance(formData);
  return error ? { ok: false, error } : { ok: true };
}

export async function createAssessment(formData: FormData): Promise<void> {
  const { supabase, tenant } = await schoolCtx();
  const classId = id(formData, "classId");
  const subjectId = id(formData, "subjectId");
  const termId = id(formData, "termId");
  const title = text(formData, "title", 200);
  const day = date(formData, "date");
  if (!classId || !subjectId || !termId || !title || !day) redirect(`/classes/${classId ?? ""}/grades?error=invalid_input`);
  const { data, error } = await supabase.from("assessments").insert({
    school_id: tenant.schoolId, class_id: classId, subject_id: subjectId, term_id: termId, title, date: day,
  }).select("id").single();
  if (error || !data) redirect(`/classes/${classId}/grades?error=forbidden`);
  redirect(`/assessments/${data.id}`);
}

export async function saveResults(formData: FormData): Promise<void> {
  const { supabase, tenant, userId } = await schoolCtx();
  const assessmentId = id(formData, "assessmentId");
  if (!assessmentId) redirect("/classes?error=invalid_input");
  const { data: a } = await supabase.from("assessments").select("class_id").eq("id", assessmentId).maybeSingle();
  if (!a) redirect("/classes?error=forbidden");
  const { rows: enrolled, cut, error: readError } = await enrolledIds(supabase, a.class_id);
  if (readError || cut) redirect(`/assessments/${assessmentId}?error=${cut ? "list_cut" : "forbidden"}`);
  const levels = await levelsForClass(supabase, tenant.schoolId, a.class_id);
  const rows = enrolled.flatMap(({ student_id }) => {
    const raw = String(formData.get(`p_${student_id}`) ?? "").trim();
    const score = raw === "" ? null : Number(raw);
    if (score !== null && (!Number.isFinite(score) || score < 0 || score > 100)) return [];
    // A chosen level wins; otherwise the level is picked from the score (lowest % per level in Settings).
    const chosen = String(formData.get(`l_${student_id}`) ?? "");
    const level = UUID.test(chosen) ? chosen : score !== null ? levelForScore(levels, score)?.id ?? "" : "";
    if (!UUID.test(level)) return [];
    return [{ school_id: tenant.schoolId, assessment_id: assessmentId, student_id, grading_level_id: level, score, entered_by: userId }];
  });
  const { error } = rows.length
    ? await supabase.from("assessment_results").upsert(rows, { onConflict: "assessment_id,student_id" })
    : { error: null };
  redirect(`/assessments/${assessmentId}?${error ? "error=forbidden" : "saved=1"}`);
}

/** Admin only (RLS requires MFA): creates or publishes a report card per enrolled student for a term. */
export async function publishReportCards(formData: FormData): Promise<void> {
  const { supabase, tenant, roles } = await schoolCtx();
  const classId = id(formData, "classId");
  const termId = id(formData, "termId");
  if (!classId || !termId || !roles.includes("school_admin")) redirect("/classes?error=forbidden");
  const { rows: enrolled, cut, error: readError } = await enrolledIds(supabase, classId);
  if (readError || cut) redirect(`/classes/${classId}/grades?error=${cut ? "list_cut" : "forbidden"}`);
  const rows = enrolled.map(({ student_id }) => ({
    school_id: tenant.schoolId, student_id, term_id: termId, status: "published",
  }));
  const { error } = rows.length
    ? await supabase.from("report_cards").upsert(rows, { onConflict: "student_id,term_id" })
    : { error: null };
  redirect(`/classes/${classId}/grades?${error ? "error=forbidden" : "published=1"}`);
}

/** Admin only: gives a teacher access to a class (all subjects or one subject). RLS checks admin + MFA switch. */
export async function assignTeacher(formData: FormData): Promise<void> {
  const { supabase, tenant, roles } = await schoolCtx();
  const classId = id(formData, "classId");
  const membershipId = id(formData, "membershipId");
  const subjectId = id(formData, "subjectId");
  const access = String(formData.get("access") ?? "edit") === "view" ? "view" : "edit";
  if (!classId || !membershipId || !roles.includes("school_admin")) redirect(`/classes/${classId ?? ""}?error=invalid_input`);
  const { error } = await supabase.from("teacher_assignments").insert({
    school_id: tenant.schoolId, class_id: classId, membership_id: membershipId, subject_id: subjectId, access,
  });
  redirect(`/classes/${classId}${error ? `?error=${error.code === "23505" ? "duplicate" : "forbidden"}` : ""}#teachers`);
}

export async function removeTeacher(formData: FormData): Promise<void> {
  const { supabase, tenant, roles } = await schoolCtx();
  const classId = id(formData, "classId");
  const assignmentId = id(formData, "assignmentId");
  if (!classId || !assignmentId || !roles.includes("school_admin")) redirect(`/classes/${classId ?? ""}?error=invalid_input`);
  const { error } = await supabase.from("teacher_assignments").delete()
    .eq("id", assignmentId).eq("class_id", classId).eq("school_id", tenant.schoolId);
  redirect(`/classes/${classId}${error ? "?error=forbidden" : ""}#teachers`);
}
