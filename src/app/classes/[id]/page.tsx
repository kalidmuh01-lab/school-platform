import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { Icon } from "@/components/Icon";
import { LinkRow, Stat } from "@/components/Panel";
import { FIELD, Initials, Notice, Pager, Pill, PILL_OUTLINE, PILL_PRIMARY } from "@/components/Teaching";
import { requireAccess } from "@/lib/session";
import { one } from "@/lib/rel";
import { tenantLocale } from "@/lib/tenant";
import { pageCount, pageParam, pageRange } from "@/lib/paging";
import { searchTerm, UUID } from "@/lib/validate";
import { canEdit, myAssignments } from "@/lib/class-access";
import { assignTeacher, enrollStudent, removeTeacher } from "../actions";
import { BackLink } from "@/components/BackLink";
import { SubmitButton } from "@/components/SubmitButton";
import { Confirm } from "@/components/Confirm";

const PAGE_SIZE = 50;
const SEARCH_SIZE = 25;

export default async function ClassPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; page?: string; sq?: string }>;
}) {
  const { supabase, tenant, roles, userId } = await requireAccess();
  if (tenant.kind !== "school") redirect("/dashboard");
  const t = getDictionary(tenantLocale(tenant));
  const c = t.classes;
  const { id } = await params;
  const sp = await searchParams;
  const { error } = sp;
  const page = pageParam(sp.page);
  const sq = searchTerm(sp.sq);
  if (!UUID.test(id)) notFound();
  const { data: cls } = await supabase.from("classes")
    .select("id, name, academic_year_id, academic_years(name, status), grade_levels(name, program_id)")
    .eq("school_id", tenant.schoolId).eq("id", id).maybeSingle();
  if (!cls) notFound();
  const isAdmin = roles.includes("school_admin");
  const archived = one(cls.academic_years)?.status !== "active";

  // Students in this class, paged on the server (CLAUDE.md 9.5).
  const [from, to] = pageRange(page, PAGE_SIZE);
  const { data: enrolledRows, count: enrolledCount } = await supabase.from("students")
    .select("id, first_name, last_name, admission_number, enrollments!inner(class_id)", { count: "exact" })
    .eq("school_id", tenant.schoolId).eq("enrollments.class_id", id)
    .order("last_name").order("first_name").order("id")
    .range(from, to);
  const enrolled = enrolledRows ?? [];
  const pages = pageCount(enrolledCount, PAGE_SIZE);
  const href = (p: number) => `/classes/${id}?page=${p}${sq ? `&sq=${encodeURIComponent(sq)}` : ""}#students`;

  // "Add student": server search, max 25 hits, then drop the ones already in a class of this program this year.
  let candidates: { id: string; first_name: string; last_name: string; admission_number: string }[] = [];
  if (isAdmin && sq) {
    const { data: hits } = await supabase.from("students").select("id, first_name, last_name, admission_number")
      .eq("school_id", tenant.schoolId).eq("status", "active")
      .or(`first_name.ilike.%${sq}%,last_name.ilike.%${sq}%,admission_number.ilike.%${sq}%`)
      .order("last_name").order("first_name").order("id").limit(SEARCH_SIZE);
    const hitIds = (hits ?? []).map((h) => h.id);
    if (hitIds.length) {
      // One class per program per year: hide students already in a class of this program.
      const program = one(cls.grade_levels)?.program_id ?? null;
      let takenQ = supabase.from("enrollments").select("student_id")
        .eq("school_id", tenant.schoolId).eq("academic_year_id", cls.academic_year_id).in("student_id", hitIds);
      takenQ = program ? takenQ.eq("program_id", program) : takenQ.is("program_id", null);
      const { data: taken } = await takenQ;
      const takenIds = new Set((taken ?? []).map((r) => r.student_id));
      candidates = (hits ?? []).filter((h) => !takenIds.has(h.id));
    }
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

  // Display only: which buttons to show. RLS still decides every read and write.
  const mine = roles.includes("teacher") ? await myAssignments(supabase, tenant.schoolId, userId, [id]) : [];
  const sees = isAdmin || mine.length > 0;
  const edit = !archived && (isAdmin || canEdit(mine, id));
  const day = new Date().toISOString().slice(0, 10);
  const head = { count: "exact", head: true } as const;
  const [marked = 0, present = 0, assessed = 0] = sees ? await Promise.all([
    supabase.from("attendance_records").select("id", head).eq("school_id", tenant.schoolId).eq("class_id", id).eq("date", day),
    supabase.from("attendance_records").select("id", head).eq("school_id", tenant.schoolId).eq("class_id", id).eq("date", day).in("status", ["present", "late"]),
    supabase.from("assessments").select("id", head).eq("school_id", tenant.schoolId).eq("class_id", id),
  ]).then((r) => r.map((x) => x.count ?? 0)) : [0, 0, 0];
  const total = enrolledCount ?? 0;
  const level = one(cls.grade_levels)?.name ?? "";
  const nameStudent = (s: { first_name: string; last_name: string }) => `${s.last_name}, ${s.first_name}`;

  const actions = sees && (
    <section aria-labelledby="actions-h" className="flex flex-col gap-3 rounded-3xl bg-white p-5 sm:p-6 lg:col-start-2 lg:row-start-1">
      <h2 id="actions-h" className="font-display text-xl font-extrabold">{c.classActions}</h2>
      {edit && total > 0 && (
        <Link href={`/classes/${id}/attendance`} className={`${PILL_PRIMARY} w-full`}>
          <Icon name="attendance" className="size-5" />{t.dashboard.takeAttendance}
        </Link>
      )}
      <div className="flex flex-col">
        {edit && <LinkRow href={`/classes/${id}/attendance`} label={c.attendance} hint={c.attendanceHint} icon="attendance" />}
        <LinkRow href={`/classes/${id}/grades`} label={c.grades} hint={edit ? c.gradesHint : c.gradesViewHint} icon="grades" />
        <LinkRow href={`/report-cards?class=${id}`} label={t.reportCards.list} hint={c.reportCardsHint} icon="reportCards" />
      </div>
    </section>
  );

  const teachersPanel = (
    <section id="teachers" aria-labelledby="teachers-h" className="flex scroll-mt-6 flex-col gap-3 rounded-3xl bg-white p-5 sm:p-6 lg:col-start-2 lg:row-start-2">
      <h2 id="teachers-h" className="font-display text-xl font-extrabold">{c.teachers}</h2>
      {assignments && assignments.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {assignments.map((a) => {
            const name = teacherName.get(a.membership_id) ?? "-";
            const [first = "", ...rest] = name.split(/\s+/);
            return (
              <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-slate-50 px-3 py-2.5">
                <Initials first={first} last={rest.at(-1) ?? ""} />
                <span className="flex min-w-0 flex-1 basis-32 flex-col">
                  <span className="font-bold">{name}</span>
                  <span className="text-sm text-slate-600">{one(a.subjects)?.name ?? c.allSubjects}</span>
                </span>
                <span className="ml-auto flex items-center gap-2">
                  <Pill tone={a.access === "view" ? "plain" : "info"}>{a.access === "view" ? c.accessView : c.accessEdit}</Pill>
                  {isAdmin && !archived && (
                    <Confirm action={removeTeacher} label={c.removeTeacher} question={t.app.areYouSure} className="inline-flex min-h-11 items-center rounded-full border-2 border-slate-200 bg-white px-4 text-sm font-bold hover:border-red-300 hover:text-red-800">
                      <input type="hidden" name="classId" value={id} />
                      <input type="hidden" name="assignmentId" value={a.id} />
                    </Confirm>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      ) : <p className="text-slate-600">{c.noTeachers}</p>}
      {isAdmin && !archived && (teachers.length > 0 ? (
        <form action={assignTeacher} className="flex flex-col gap-3 border-t border-slate-200 pt-4">
          <input type="hidden" name="classId" value={id} />
          <label className="flex flex-col gap-1.5 text-sm font-bold">{c.teacher}
            <select name="membershipId" required className={FIELD}>
              {teachers.map((m) => <option key={m.id} value={m.id}>{teacherName.get(m.id) ?? "-"}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-sm font-bold">{c.subject}
              <select name="subjectId" className={FIELD}>
                <option value="">{c.allSubjects}</option>
                {subjects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-bold">{c.access}
              <select name="access" className={FIELD}>
                <option value="edit">{c.accessEdit}</option>
                <option value="view">{c.accessView}</option>
              </select>
            </label>
          </div>
          <SubmitButton className={`${PILL_PRIMARY} self-start`}>{c.assign}</SubmitButton>
        </form>
      ) : <p className="text-sm text-slate-600">{c.noTeacherMembers}</p>)}
    </section>
  );

  return (
    <main className="board mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
      <header className="flex flex-col gap-3">
        <BackLink href="/classes">{c.title}</BackLink>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-3xl font-black sm:text-4xl">{level ? `${level} ${cls.name}` : cls.name}</h1>
            <p className="flex flex-wrap items-center gap-2 text-slate-600">
              <span>{one(cls.academic_years)?.name}</span>
              {archived && <Pill>{c.archived}</Pill>}
              {!archived && sees && !edit && <Pill tone="info">{c.accessView}</Pill>}
            </p>
          </div>
        </div>
      </header>
      {error && <Notice tone="bad" role="alert">{error === "duplicate" ? c.duplicate : c.error}</Notice>}

      {sees && (
        <section aria-label={t.dashboard.atAGlance} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label={c.statStudents} value={total} />
          <Stat label={t.dashboard.presentToday} value={marked ? `${present} / ${total}` : "–"} tone={archived ? "plain" : marked ? "good" : "warn"}
            hint={marked ? t.dashboard.statusDone : t.dashboard.statusNotMarked} />
          <Stat label={c.teachers} value={(assignments ?? []).length} />
          <Stat label={c.statAssessments} value={assessed} href={`/classes/${id}/grades`} />
        </section>
      )}

      {/* Phones: actions, students, teachers. Desktop: students on the left, actions and teachers on the right. */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
        {actions}
          <section aria-labelledby="students" className="flex min-w-0 flex-col gap-3 rounded-3xl bg-white p-5 sm:p-6 lg:col-start-1 lg:row-span-2 lg:row-start-1">
            <h2 id="students" className="font-display text-xl font-extrabold">{c.students} <span className="font-sans text-base font-semibold text-slate-600">({total})</span></h2>
            {enrolled.length > 0 ? (
              <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {enrolled.map((st) => (
                  <li key={st.id}>
                    <Link href={`/students/${st.id}`} className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-2.5 hover:ring-2 hover:ring-slate-200">
                      <Initials first={st.first_name} last={st.last_name} />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-bold">{nameStudent(st)}</span>
                        <span className="text-sm text-slate-600">{st.admission_number}</span>
                      </span>
                      <span aria-hidden className="text-lg text-slate-400">›</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-slate-600">{c.noStudents}</p>}
            <Pager page={page} pages={pages} href={href} labels={c} />
            {isAdmin && !archived && (
              <div id="add-student" className="flex scroll-mt-6 flex-col gap-3 border-t border-slate-200 pt-4">
                <h3 className="font-display text-lg font-extrabold">{c.addStudent}</h3>
                <form className="flex gap-2" role="search" action={`/classes/${id}#add-student`}>
                  <label className="sr-only" htmlFor="sq">{c.studentSearch}</label>
                  <input id="sq" name="sq" defaultValue={sq ?? ""} placeholder={c.studentSearch} maxLength={50}
                    className={`${FIELD} min-w-0 flex-1`} />
                  <SubmitButton className={PILL_OUTLINE}>{c.studentSearchButton}</SubmitButton>
                </form>
                {!sq ? <p className="text-sm text-slate-600">{c.searchHint}</p>
                  : candidates.length > 0 ? (
                  <form action={enrollStudent} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <input type="hidden" name="classId" value={id} />
                    <label className="flex flex-1 flex-col gap-1.5 text-sm font-bold">{c.addStudent}
                      <select name="studentId" required className={FIELD}>
                        {candidates.map((s) => <option key={s.id} value={s.id}>{s.last_name}, {s.first_name} ({s.admission_number})</option>)}
                      </select>
                    </label>
                    <SubmitButton className={PILL_PRIMARY}>{c.enroll}</SubmitButton>
                  </form>
                ) : <p className="text-sm text-slate-600">{c.noMatches}</p>}
              </div>
            )}
          </section>
        {teachersPanel}
      </div>
    </main>
  );
}
