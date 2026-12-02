import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { one } from "@/lib/rel";
import { tenantLocale } from "@/lib/tenant";
import { UUID } from "@/lib/validate";
import { assignTeacher, enrollStudent, removeTeacher } from "../actions";

export default async function ClassPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }>;
}) {
  const { supabase, tenant, roles } = await requireAccess();
  if (tenant.kind !== "school") redirect("/dashboard");
  const t = getDictionary(tenantLocale(tenant));
  const { id } = await params;
  const { error } = await searchParams;
  if (!UUID.test(id)) notFound();
  const { data: cls } = await supabase.from("classes")
    .select("id, name, academic_year_id, academic_years(name), grade_levels(name, program_id)")
    .eq("school_id", tenant.schoolId).eq("id", id).maybeSingle();
  if (!cls) notFound();
  const isAdmin = roles.includes("school_admin");

  const { data: enrolled } = await supabase.from("enrollments")
    .select("id, students(id, first_name, last_name, admission_number)").eq("class_id", id).limit(500);
  // Students not yet in any class this year (admin only).
  let candidates: { id: string; first_name: string; last_name: string; admission_number: string }[] = [];
  if (isAdmin) {
    // One class per program per year: hide students already in a class of this program.
    const program = one(cls.grade_levels)?.program_id ?? null;
    let takenQ = supabase.from("enrollments").select("student_id")
      .eq("school_id", tenant.schoolId).eq("academic_year_id", cls.academic_year_id).limit(5000);
    takenQ = program ? takenQ.eq("program_id", program) : takenQ.is("program_id", null);
    const { data: taken } = await takenQ;
    const takenIds = new Set((taken ?? []).map((r) => r.student_id));
    const { data: all } = await supabase.from("students").select("id, first_name, last_name, admission_number")
      .eq("school_id", tenant.schoolId).eq("status", "active").order("last_name").limit(500);
    candidates = (all ?? []).filter((s) => !takenIds.has(s.id));
  }

  // Teachers of this class. Admins see all; a teacher only sees own rows (RLS).
  const { data: assignments } = await supabase.from("teacher_assignments")
    .select("id, access, membership_id, subjects(name)").eq("class_id", id).limit(100);
  const classProgram = one(cls.grade_levels)?.program_id ?? null;
  let teachers: { id: string; user_id: string }[] = [];
  // Subjects of the class's own program plus whole-school subjects.
  let subjects: { id: string; name: string }[] = [];
  if (isAdmin) {
    const [{ data: tm }, { data: subs }] = await Promise.all([
      supabase.from("memberships").select("id, user_id").eq("school_id", tenant.schoolId).eq("role", "teacher").eq("status", "active").limit(300),
      supabase.from("subjects").select("id, name, program_id").eq("school_id", tenant.schoolId).order("name").limit(200),
    ]);
    teachers = tm ?? [];
    subjects = (subs ?? []).filter((x) => x.program_id === null || x.program_id === classProgram);
  }
  const memberIds = new Set([...teachers.map((m) => m.id), ...(assignments ?? []).map((a) => a.membership_id)]);
  const { data: tms } = memberIds.size
    ? await supabase.from("memberships").select("id, user_id").in("id", [...memberIds])
    : { data: [] as { id: string; user_id: string }[] };
  const userIds = [...new Set((tms ?? []).map((m) => m.user_id))];
  const { data: profiles } = userIds.length
    ? await supabase.from("profiles").select("user_id, full_name").in("user_id", userIds)
    : { data: [] as { user_id: string; full_name: string }[] };
  const nameByUser = new Map((profiles ?? []).map((p) => [p.user_id, p.full_name || "-"]));
  const teacherName = new Map((tms ?? []).map((m) => [m.id, nameByUser.get(m.user_id) ?? "-"]));

  return (
    <main className="mx-auto flex min-h-dvh max-w-4xl flex-col gap-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{cls.name} <span className="text-base font-normal text-slate-600">{one(cls.grade_levels)?.name} · {one(cls.academic_years)?.name}</span></h1>
        <Link href="/classes" className="text-sm underline">{t.classes.back}</Link>
      </header>
      {error && <p role="alert" className="rounded bg-red-50 p-2 text-red-800">{error === "duplicate" ? t.classes.duplicate : t.classes.error}</p>}
      <nav className="flex gap-3">
        <Link href={`/classes/${id}/attendance`} className="rounded bg-slate-900 px-3 py-2 text-sm font-medium text-white">{t.classes.attendance}</Link>
        <Link href={`/classes/${id}/grades`} className="rounded bg-slate-900 px-3 py-2 text-sm font-medium text-white">{t.classes.grades}</Link>
      </nav>
      <section id="teachers" className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{t.classes.teachers}</h2>
        {assignments && assignments.length > 0 ? (
          <ul className="divide-y divide-slate-200 rounded border border-slate-300">
            {assignments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                <span>{teacherName.get(a.membership_id) ?? "-"}</span>
                <span className="text-sm text-slate-600">{one(a.subjects)?.name ?? t.classes.allSubjects} · {a.access === "view" ? t.classes.accessView : t.classes.accessEdit}</span>
                {isAdmin && (
                  <form action={removeTeacher}>
                    <input type="hidden" name="classId" value={id} />
                    <input type="hidden" name="assignmentId" value={a.id} />
                    <button type="submit" className="text-sm underline">{t.classes.removeTeacher}</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : <p className="text-slate-600">{t.classes.noTeachers}</p>}
        {isAdmin && (teachers.length > 0 ? (
          <form action={assignTeacher} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <input type="hidden" name="classId" value={id} />
            <label className="flex flex-1 flex-col text-sm">{t.classes.teacher}
              <select name="membershipId" required className="rounded border border-slate-400 p-2">
                {teachers.map((m) => <option key={m.id} value={m.id}>{teacherName.get(m.id) ?? "-"}</option>)}
              </select>
            </label>
            <label className="flex flex-col text-sm">{t.classes.subject}
              <select name="subjectId" className="rounded border border-slate-400 p-2">
                <option value="">{t.classes.allSubjects}</option>
                {subjects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col text-sm">{t.classes.access}
              <select name="access" className="rounded border border-slate-400 p-2">
                <option value="edit">{t.classes.accessEdit}</option>
                <option value="view">{t.classes.accessView}</option>
              </select>
            </label>
            <button type="submit" className="rounded bg-slate-900 px-3 py-2 text-sm font-medium text-white">{t.classes.assign}</button>
          </form>
        ) : <p className="text-sm text-slate-600">{t.classes.noTeacherMembers}</p>)}
      </section>
      <h2 className="text-lg font-semibold">{t.classes.students}</h2>
      {enrolled && enrolled.length > 0 ? (
        <ul className="divide-y divide-slate-200 rounded border border-slate-300">
          {enrolled.map((e) => { const st = one(e.students); return st && (
            <li key={e.id} className="flex justify-between gap-3 p-3">
              <Link href={`/students/${st.id}`} className="underline">{st.last_name}, {st.first_name}</Link>
              <span className="text-sm text-slate-600">{st.admission_number}</span>
            </li>
          ); })}
        </ul>
      ) : <p className="text-slate-600">{t.classes.noStudents}</p>}
      {isAdmin && candidates.length > 0 && (
        <form action={enrollStudent} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <input type="hidden" name="classId" value={id} />
          <label className="flex flex-1 flex-col text-sm">{t.classes.addStudent}
            <select name="studentId" required className="rounded border border-slate-400 p-2">
              {candidates.map((s) => <option key={s.id} value={s.id}>{s.last_name}, {s.first_name} ({s.admission_number})</option>)}
            </select>
          </label>
          <button type="submit" className="rounded bg-slate-900 px-3 py-2 text-sm font-medium text-white">{t.classes.enroll}</button>
        </form>
      )}
    </main>
  );
}
