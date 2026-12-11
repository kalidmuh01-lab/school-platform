import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { BackLink } from "@/components/BackLink";
import { SubmitButton } from "@/components/SubmitButton";
import { FIELD, Notice, Pill, PILL_OUTLINE_SM, PILL_PRIMARY } from "@/components/Teaching";
import { loadMemberLabels, memberLabel } from "@/lib/member-labels";
import { one } from "@/lib/rel";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { ALL_DAYS, gridKey, hhmm, pickTerm, visibleDays, type LessonError } from "@/lib/timetable";
import { UUID } from "@/lib/validate";
import { myAssignments } from "@/lib/class-access";
import type { Role } from "@/lib/access";
import type { createClient } from "@/lib/supabase/server";
import { addLesson, removeLesson } from "../../timetable-actions";

const ERRORS: readonly LessonError[] = ["slot_taken", "teacher_busy", "archived", "forbidden", "invalid_input"];
/** At most 7 days x 50 lesson times per class and term (the database caps sort_order at 50). */
const MAX_LESSONS = 7 * 51;

type Entry = { id: string; weekday: number; period_id: string; room: string | null; teacher_membership_id: string | null; subjects: unknown };

export default async function TimetablePage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ term?: string; error?: string; ok?: string }>;
}) {
  const { supabase, tenant, roles, userId } = await requireAccess();
  if (tenant.kind !== "school") redirect("/dashboard");
  const t = getDictionary(tenantLocale(tenant));
  const tt = t.timetable;
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();

  // The class must be in the domain's school (RLS checks it again).
  const { data: cls } = await supabase.from("classes")
    .select("id, name, academic_year_id, academic_years(status), grade_levels(name, program_id)")
    .eq("school_id", tenant.schoolId).eq("id", id).maybeSingle();
  if (!cls) notFound();
  const isAdmin = roles.includes("school_admin");
  // Who may open the page (display only: RLS on timetable_entries decides the rows):
  // school admins, teachers with access to this class, and parents of a child enrolled in it.
  // Everyone else gets "not found", never an empty timetable of a class they have nothing to do with.
  const access = isAdmin ? "admin" : await teacherOrParentOf(supabase, tenant.schoolId, userId, id, roles);
  if (!access) notFound();
  // A parent comes from their child's page, so "back" goes to their children, not to the class.
  const back = access === "parent" ? { href: "/students", label: t.dashboard.myChildren } : { href: `/classes/${id}`, label: t.classes.back };
  const archived = one(cls.academic_years)?.status !== "active";
  const program = one(cls.grade_levels)?.program_id ?? null;
  const level = one(cls.grade_levels)?.name ?? "";

  const [{ data: terms }, { data: periods }] = await Promise.all([
    supabase.from("terms").select("id, number, starts_on, ends_on").eq("school_id", tenant.schoolId)
      .eq("academic_year_id", cls.academic_year_id).order("number"),
    supabase.from("timetable_periods").select("id, name, starts_at, ends_at, sort_order").eq("school_id", tenant.schoolId)
      .order("sort_order").limit(60),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const term = pickTerm(terms ?? [], today, sp.term);

  const [{ data: entryRows }, { data: subjectRows }, { data: teacherRows }] = await Promise.all([
    term
      ? supabase.from("timetable_entries").select("id, weekday, period_id, room, teacher_membership_id, subjects(name)")
        .eq("school_id", tenant.schoolId).eq("class_id", id).eq("term_id", term.id).limit(MAX_LESSONS)
      : Promise.resolve({ data: [] as Entry[] }),
    // The form and teacher names are for admins only (others cannot read other people's profiles).
    isAdmin
      ? supabase.from("subjects").select("id, name, program_id").eq("school_id", tenant.schoolId).order("name").limit(200)
      : Promise.resolve({ data: [] as { id: string; name: string; program_id: string | null }[] }),
    isAdmin
      ? supabase.from("memberships").select("id, user_id, status").eq("school_id", tenant.schoolId).eq("role", "teacher").limit(300)
      : Promise.resolve({ data: [] as { id: string; user_id: string; status: string }[] }),
  ]);
  const entries = (entryRows ?? []) as Entry[];
  const subjects = (subjectRows ?? []).filter((x) => x.program_id === null || x.program_id === program);
  const teachers = teacherRows ?? [];
  const labels = await loadMemberLabels(supabase, tenant.schoolId, teachers);
  const teacherName = (mid: string | null) => (isAdmin && mid ? memberLabel(labels.get(mid)) : null);

  const cells = new Map(entries.map((e) => [gridKey(e.weekday, e.period_id), e]));
  const days = visibleDays(entries);
  const dayName = (d: number) => tt.days[`d${d}` as keyof typeof tt.days];
  const periodList = periods ?? [];
  const periodName = new Map(periodList.map((p) => [p.id, p.name]));
  const subjectOf = (e: Entry) => (one(e.subjects as { name: string } | { name: string }[] | null)?.name ?? "-");
  const error = ERRORS.find((e) => e === sp.error);
  const edit = isAdmin && !archived && Boolean(term);
  const canAdd = edit && periodList.length > 0 && subjects.length > 0;

  const removeButton = (e: Entry) => edit && (
    <form action={removeLesson}>
      <input type="hidden" name="classId" value={id} />
      <input type="hidden" name="termId" value={term?.id ?? ""} />
      <input type="hidden" name="entryId" value={e.id} />
      <SubmitButton
        aria-label={tt.removeLabel.replace("{subject}", subjectOf(e)).replace("{day}", dayName(e.weekday)).replace("{period}", periodName.get(e.period_id) ?? "")}
        className="-mx-2 inline-flex min-h-11 items-center rounded-full px-2 text-sm font-bold text-red-700 underline hover:bg-red-50">
        {tt.remove}
      </SubmitButton>
    </form>
  );

  const lesson = (e: Entry) => (
    <span className="flex flex-col">
      <span className="font-bold text-slate-900">{subjectOf(e)}</span>
      {e.room && <span className="text-sm text-slate-600">{e.room}</span>}
      {teacherName(e.teacher_membership_id) && <span className="text-sm text-slate-600">{teacherName(e.teacher_membership_id)}</span>}
    </span>
  );

  return (
    <main className="board mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
      <header className="flex flex-col gap-3">
        <BackLink href={back.href}>{back.label}</BackLink>
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-3xl font-black sm:text-4xl">{level ? `${level} ${cls.name}` : cls.name}</h1>
          <p className="flex flex-wrap items-center gap-2 text-slate-600">
            <span>{tt.title}</span>
            {archived && <Pill>{t.classes.archived}</Pill>}
          </p>
        </div>
      </header>

      {error && <Notice tone="bad" role="alert">{tt.errors[error]}</Notice>}
      {sp.ok && !error && <Notice tone="good" role="status">{t.classes.saved}</Notice>}

      {(terms ?? []).length === 0 ? (
        <Notice tone="warn">
          {tt.noTerms}{" "}
          {isAdmin && <Link href="/settings#terms" className="font-bold underline">{tt.noTermsLink}</Link>}
        </Notice>
      ) : (
        <form className="flex flex-wrap items-end gap-3" action={`/classes/${id}/timetable`}>
          <label className="flex flex-col gap-1.5 text-sm font-bold">{t.reportCards.term}
            <select name="term" defaultValue={term?.id} className={`${FIELD} min-h-11`}>
              {(terms ?? []).map((x) => <option key={x.id} value={x.id}>{t.reportCards.term} {x.number}</option>)}
            </select>
          </label>
          <SubmitButton className={PILL_OUTLINE_SM}>{tt.show}</SubmitButton>
        </form>
      )}

      {periodList.length === 0 ? (
        <Notice tone="warn">
          {tt.noPeriods}{" "}
          {isAdmin && <Link href="/settings#periods" className="font-bold underline">{tt.noPeriodsLink}</Link>}
        </Notice>
      ) : term && (
        <section aria-labelledby="timetable-h" className="flex min-w-0 flex-col gap-4 rounded-3xl bg-white p-4 sm:p-6">
          <h2 id="timetable-h" className="sr-only">{tt.title}</h2>
          {entries.length === 0 && <p className="text-slate-600">{tt.empty}</p>}

          {/* Desktop: the week as a table. */}
          <div className="hidden overflow-x-auto sm:block">
            <table aria-label={tt.title} className="w-full border-separate border-spacing-1 text-left">
              <thead>
                <tr>
                  <td className="w-32" />
                  {days.map((d) => <th key={d} scope="col" className="px-3 py-2 text-sm font-bold text-slate-700">{dayName(d)}</th>)}
                </tr>
              </thead>
              <tbody>
                {periodList.map((p) => (
                  <tr key={p.id}>
                    <th scope="row" className="rounded-2xl bg-slate-50 px-3 py-2 align-top text-sm">
                      <span className="block font-bold">{p.name}</span>
                      <span className="block font-normal text-slate-600 tabular-nums">{hhmm(p.starts_at)}–{hhmm(p.ends_at)}</span>
                    </th>
                    {days.map((d) => {
                      const e = cells.get(gridKey(d, p.id));
                      return (
                        <td key={d} className={`min-w-28 rounded-2xl px-3 py-2 align-top ${e ? "bg-primary-tint" : "bg-slate-50/60"}`}>
                          {e && <>{lesson(e)}{removeButton(e)}</>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phones: one day at a time, no sideways scrolling. */}
          <div className="flex flex-col gap-4 sm:hidden">
            {days.map((d) => {
              const list = periodList.flatMap((p) => {
                const e = cells.get(gridKey(d, p.id));
                return e ? [{ p, e }] : [];
              });
              return (
                <section key={d} aria-labelledby={`day-${d}`} className="flex flex-col gap-2">
                  <h3 id={`day-${d}`} className="font-display text-lg font-extrabold">{dayName(d)}</h3>
                  {list.length === 0 ? <p className="text-sm text-slate-600">{tt.dayEmpty}</p> : (
                    <ul className="flex flex-col gap-2">
                      {list.map(({ p, e }) => (
                        <li key={e.id} className="flex flex-wrap items-start gap-3 rounded-2xl bg-slate-50 px-3 py-2.5">
                          <span className="w-24 shrink-0 text-sm">
                            <span className="block font-bold tabular-nums">{hhmm(p.starts_at)}–{hhmm(p.ends_at)}</span>
                            <span className="block text-slate-600">{p.name}</span>
                          </span>
                          <span className="min-w-0 flex-1">{lesson(e)}</span>
                          {removeButton(e)}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </section>
      )}

      {edit && periodList.length > 0 && subjects.length === 0 && (
        <Notice tone="warn">
          {tt.noSubjects} <Link href="/settings#subjects" className="font-bold underline">{tt.noSubjectsLink}</Link>
        </Notice>
      )}

      {canAdd && term && (
        <section id="add-lesson" aria-labelledby="add-lesson-h" className="flex scroll-mt-6 flex-col gap-3 rounded-3xl bg-white p-5 sm:p-6">
          <h2 id="add-lesson-h" className="font-display text-xl font-extrabold">{tt.addTitle}</h2>
          <form action={addLesson} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <input type="hidden" name="classId" value={id} />
            <input type="hidden" name="termId" value={term.id} />
            <label className="flex flex-col gap-1.5 text-sm font-bold">{tt.day}
              <select name="weekday" required className={`${FIELD} min-h-11`}>
                {ALL_DAYS.map((d) => <option key={d} value={d}>{dayName(d)}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-bold">{tt.period}
              <select name="periodId" required className={`${FIELD} min-h-11`}>
                {periodList.map((p) => <option key={p.id} value={p.id}>{p.name} ({hhmm(p.starts_at)}–{hhmm(p.ends_at)})</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-bold">{tt.subject}
              <select name="subjectId" required className={`${FIELD} min-h-11`}>
                {subjects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-bold">{tt.teacher}
              <select name="teacherId" className={`${FIELD} min-h-11`}>
                <option value="">{tt.noTeacher}</option>
                {teachers.filter((m) => m.status !== "disabled").map((m) => <option key={m.id} value={m.id}>{memberLabel(labels.get(m.id))}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-bold">{tt.room}
              <input name="room" maxLength={50} autoComplete="off" className={`${FIELD} min-h-11`} />
            </label>
            <div className="flex items-end">
              <SubmitButton className={`${PILL_PRIMARY} w-full`}>{tt.add}</SubmitButton>
            </div>
          </form>
        </section>
      )}
    </main>
  );
}

type Client = Awaited<ReturnType<typeof createClient>>;

/** A teacher with any access to the class, or a parent with a child enrolled in it (both read with RLS). */
async function teacherOrParentOf(
  supabase: Client, schoolId: string, userId: string, classId: string, roles: readonly Role[],
): Promise<"teacher" | "parent" | null> {
  if (roles.includes("teacher") && (await myAssignments(supabase, schoolId, userId, [classId])).length > 0) return "teacher";
  if (!roles.includes("parent")) return null;
  // RLS returns only the parent's own children's enrollments.
  const { count } = await supabase.from("enrollments").select("student_id", { count: "exact", head: true })
    .eq("school_id", schoolId).eq("class_id", classId);
  return (count ?? 0) > 0 ? "parent" : null;
}
