import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { FIELD, Initials, LevelPill, levelStyle, Notice, Pill } from "@/components/Teaching";
import { requireAccess } from "@/lib/session";
import { one } from "@/lib/rel";
import { tenantLocale } from "@/lib/tenant";
import { UUID } from "@/lib/validate";
import { fetchAll } from "@/lib/paging";
import { saveResults } from "@/app/classes/actions";
import { levelsForClass } from "@/lib/grading";
import { canEdit, myAssignments } from "@/lib/class-access";
import { SubmitButton } from "@/components/SubmitButton";

type Rel<T> = T | T[] | null;
type AssessmentRow = {
  id: string; title: string; date: string; class_id: string; subject_id: string;
  subjects: Rel<{ name: string }>;
  classes: Rel<{ name: string; grade_levels: Rel<{ name: string }>; academic_years: Rel<{ status: string }> }>;
};

export default async function AssessmentPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { supabase, tenant, roles, userId } = await requireAccess();
  if (tenant.kind !== "school") redirect("/dashboard");
  const locale = tenantLocale(tenant);
  const t = getDictionary(locale);
  const c = t.classes;
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();
  const { data } = await supabase.from("assessments")
    .select("id, title, date, class_id, subject_id, subjects(name), classes(name, grade_levels(name), academic_years(status))")
    .eq("school_id", tenant.schoolId).eq("id", id).maybeSingle();
  const a = data as AssessmentRow | null;
  if (!a) notFound();
  // R20: every view of grades is audited (one row per opened assessment).
  await supabase.rpc("log_view", { p_table: "assessments", p_id: a.id });
  // R4: read every row in .range() pages; if the cap is hit the page says so.
  const [{ rows: enrolled, cut: cutA }, { rows: results, cut: cutB }, levels] = await Promise.all([
    fetchAll((from, to) => supabase.from("enrollments").select("student_id, students(id, first_name, last_name, admission_number)").eq("class_id", a.class_id).order("student_id").range(from, to)),
    fetchAll((from, to) => supabase.from("assessment_results").select("student_id, grading_level_id, score").eq("assessment_id", id).order("student_id").range(from, to)),
    levelsForClass(supabase, tenant.schoolId, a.class_id),
  ]);
  const cut = cutA || cutB;
  const byStudent = new Map(results.map((r) => [r.student_id, r]));
  const students = enrolled.flatMap((e) => { const s = one(e.students); return s ? [s] : []; })
    .sort((x, y) => x.last_name.localeCompare(y.last_name));

  // Display only: the form is shown where this user may edit. RLS still decides every write.
  const cls = one(a.classes);
  const archived = one(cls?.academic_years)?.status !== "active";
  const mine = roles.includes("teacher") ? await myAssignments(supabase, tenant.schoolId, userId, [a.class_id]) : [];
  const edit = !archived && (roles.includes("school_admin") || canEdit(mine, a.class_id, a.subject_id));
  const label = (l: { label_en: string; label_so: string }) => (locale === "so" ? l.label_so : l.label_en);
  const levelIndex = new Map(levels.map((l, i) => [l.id, i]));
  const gradeName = one(cls?.grade_levels)?.name;
  const className = cls ? (gradeName ? `${gradeName} ${cls.name}` : cls.name) : "";
  const dateLabel = new Intl.DateTimeFormat(locale === "so" ? "so-SO" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${a.date}T00:00:00Z`));
  const done = students.filter((s) => byStudent.get(s.id)?.grading_level_id).length;

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-4 p-4 sm:p-6">
      <header className="flex flex-col gap-3">
        <Link href={`/classes/${a.class_id}/grades`} className="self-start text-sm font-bold text-primary-dark hover:underline">‹ {c.back}</Link>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-3xl font-black">{a.title}</h1>
            <p className="text-slate-600">{one(a.subjects)?.name} · {className} · {dateLabel}</p>
          </div>
          <span className="flex flex-wrap gap-2">
            {archived ? <Pill>{c.archived}</Pill> : !edit && <Pill tone="info">{c.accessView}</Pill>}
            {students.length > 0 && <Pill tone={done === students.length ? "good" : "warn"}>{done} / {students.length}</Pill>}
          </span>
        </div>
      </header>
      {sp.error && <Notice tone="bad" role="alert">{c.error}</Notice>}
      {cut && <Notice tone="warn" role="status">{c.listCut}</Notice>}
      {sp.saved && <Notice tone="good" role="status">{c.saved}</Notice>}
      {levels.length > 0 && (
        <section aria-label={c.levelsTitle} className="flex flex-wrap gap-2">
          {levels.map((l, i) => <LevelPill key={l.id} code={l.code} label={label(l)} index={i} />)}
        </section>
      )}
      {students.length === 0 ? <p className="text-slate-600">{c.noStudents}</p> : !edit ? (
        <ul className="flex flex-col gap-2">
          {students.map((s) => {
            const r = byStudent.get(s.id);
            const l = levels.find((x) => x.id === r?.grading_level_id);
            return (
              <li key={s.id} className="flex items-center gap-3 rounded-3xl bg-slate-50 p-3 pl-4">
                <Initials first={s.first_name} last={s.last_name} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-bold">{s.first_name} {s.last_name}</span>
                  <span className="text-sm text-slate-600">{s.admission_number}</span>
                </span>
                {r?.score != null && <span className="text-sm font-semibold text-slate-600 tabular-nums">{r.score}%</span>}
                {l ? <LevelPill code={l.code} index={levelIndex.get(l.id)} /> : <Pill>–</Pill>}
              </li>
            );
          })}
        </ul>
      ) : (
        <form action={saveResults} className="flex flex-col gap-2">
          <input type="hidden" name="assessmentId" value={id} />
          {students.map((s) => {
            const r = byStudent.get(s.id);
            return (
              <fieldset key={s.id} className="flex flex-col gap-3 rounded-3xl bg-slate-50 p-3 pl-4 md:flex-row md:items-center">
                <legend className="sr-only">{s.last_name}, {s.first_name}</legend>
                <span aria-hidden className="flex min-w-0 flex-1 items-center gap-3">
                  <Initials first={s.first_name} last={s.last_name} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-bold">{s.first_name} {s.last_name}</span>
                    <span className="text-sm text-slate-600">{s.admission_number}</span>
                  </span>
                </span>
                <span className="flex w-full flex-wrap items-center gap-1.5 md:w-auto">
                  {levels.map((l, i) => (
                    <label key={l.id} className="flex-1 cursor-pointer sm:flex-none" title={label(l)}>
                      <input type="radio" name={`l_${s.id}`} value={l.id} defaultChecked={r?.grading_level_id === l.id} className="peer sr-only" />
                      <span className={`inline-flex min-h-11 w-full min-w-12 items-center justify-center rounded-full border-2 border-slate-200 bg-white px-3.5 font-black text-slate-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary ${levelStyle(l.code, i).checked}`}>
                        {l.code}<span className="sr-only"> {label(l)}</span>
                      </span>
                    </label>
                  ))}
                  <label className="flex-1 cursor-pointer sm:flex-none">
                    <input type="radio" name={`l_${s.id}`} value="" defaultChecked={!r?.grading_level_id} className="peer sr-only" />
                    <span className="inline-flex min-h-11 w-full min-w-11 items-center justify-center rounded-full border-2 border-dashed border-slate-200 bg-white px-3 font-bold text-slate-400 peer-checked:border-slate-400 peer-checked:text-slate-700 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
                      –<span className="sr-only"> {c.noLevel}</span>
                    </span>
                  </label>
                  <label className="sr-only" htmlFor={`p_${s.id}`}>{c.score}</label>
                  <input id={`p_${s.id}`} name={`p_${s.id}`} type="number" min={0} max={100} step="0.5" placeholder="%"
                    defaultValue={r?.score ?? ""} className={`${FIELD} ml-1 w-24 tabular-nums`} />
                </span>
              </fieldset>
            );
          })}
          <div className="sticky bottom-24 z-10 mt-2 flex justify-end lg:bottom-4">
            <SubmitButton className="bg-primary min-h-12 w-full font-bold text-white shadow-sm sm:w-auto">{c.saveResults}</SubmitButton>
          </div>
        </form>
      )}
    </main>
  );
}
