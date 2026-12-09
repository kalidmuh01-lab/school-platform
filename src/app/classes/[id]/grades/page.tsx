import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { Icon } from "@/components/Icon";
import { FIELD, Notice, Pill, PILL_PRIMARY } from "@/components/Teaching";
import { requireAccess } from "@/lib/session";
import { one } from "@/lib/rel";
import { tenantLocale } from "@/lib/tenant";
import { classProgram } from "@/lib/grading";
import { UUID } from "@/lib/validate";
import { cutList } from "@/lib/paging";
import { canEdit, myAssignments } from "@/lib/class-access";
import { createAssessment, publishReportCards } from "../../actions";
import { BackLink } from "@/components/BackLink";
import { SubmitButton } from "@/components/SubmitButton";
import { DateField } from "@/components/DateField";

const ASSESSMENT_LIMIT = 200;

export default async function GradesPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; published?: string }>;
}) {
  const { supabase, tenant, roles, userId } = await requireAccess();
  if (tenant.kind !== "school") redirect("/dashboard");
  const locale = tenantLocale(tenant);
  const t = getDictionary(locale);
  const c = t.classes;
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();
  const { data: cls } = await supabase.from("classes").select("id, name, academic_year_id, academic_years(status), grade_levels(name)")
    .eq("school_id", tenant.schoolId).eq("id", id).maybeSingle();
  if (!cls) notFound();
  const program = await classProgram(supabase, id);
  const [{ data: assessmentRows }, { data: allSubjects }, { data: terms }] = await Promise.all([
    supabase.from("assessments").select("id, title, date, subjects(name), terms(number)").eq("class_id", id).order("date", { ascending: false }).limit(ASSESSMENT_LIMIT + 1),
    supabase.from("subjects").select("id, name, program_id").eq("school_id", tenant.schoolId).order("name"),
    supabase.from("terms").select("id, number, starts_on, ends_on").eq("academic_year_id", cls.academic_year_id).order("number"),
  ]);
  const { rows: assessments, cut } = cutList(assessmentRows, ASSESSMENT_LIMIT);
  const today = new Date().toISOString().slice(0, 10);
  const isAdmin = roles.includes("school_admin");
  const archived = one(cls.academic_years)?.status !== "active";
  // Display only: offer the form for subjects this user may edit. RLS still decides the insert.
  const mine = roles.includes("teacher") ? await myAssignments(supabase, tenant.schoolId, userId, [id]) : [];
  const subjects = (allSubjects ?? []).filter((x) => x.program_id === null || x.program_id === program)
    .filter((x) => isAdmin || canEdit(mine, id, x.id));
  const edit = !archived && subjects.length > 0;
  // Default to the term we are in now, else the latest one that has started, else the first.
  const termList = terms ?? [];
  const currentTerm = termList.find((x) => x.starts_on <= today && today <= x.ends_on)
    ?? [...termList].reverse().find((x) => x.starts_on <= today) ?? termList[0];
  const level = one(cls.grade_levels)?.name ?? "";
  const fmt = new Intl.DateTimeFormat(locale === "so" ? "so-SO" : "en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <main className="board mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
      <header className="flex flex-col gap-3">
        <BackLink href={`/classes/${id}`}>{c.back}</BackLink>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-3xl font-black">{level ? `${level} ${cls.name}` : cls.name}</h1>
            <p className="flex flex-wrap items-center gap-2 text-slate-600">
              <span>{c.grades}</span>
              {archived ? <Pill>{c.archived}</Pill> : !edit && <Pill tone="info">{c.accessView}</Pill>}
            </p>
          </div>
          {/* A jump to the form, only when the list is long enough to push the form out of sight. */}
          {edit && assessments.length >= 3 && <a href="#new-assessment" className={PILL_PRIMARY}><Icon name="plus" className="size-5" />{c.newAssessment}</a>}
        </div>
      </header>
      {sp.error && <Notice tone="bad" role="alert">{c.error}</Notice>}
      {sp.published && <Notice tone="good" role="status">{c.publishedOk}</Notice>}
      {cut && <Notice tone="warn" role="status">{c.listCut}</Notice>}

      <section aria-labelledby="assessments-h" className="flex flex-col gap-3 rounded-3xl bg-white p-5 sm:p-6">
        <h2 id="assessments-h" className="font-display text-xl font-extrabold">{c.statAssessments}</h2>
        {assessments.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {assessments.map((a) => (
              <li key={a.id}>
                <Link href={`/assessments/${a.id}`} className="group flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-3 hover:ring-2 hover:ring-slate-200">
                  <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary-tint text-primary-dark">
                    <Icon name="grades" className="size-5" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-bold">{a.title}</span>
                    <span className="text-sm text-slate-600">{one(a.subjects)?.name} · {t.reportCards.term} {one(a.terms)?.number}</span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold text-slate-600 tabular-nums">{fmt.format(new Date(`${a.date}T00:00:00Z`))}</span>
                  <span aria-hidden className="text-lg text-slate-400 group-hover:text-slate-700">›</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="text-slate-600">{c.noAssessments}</p>}
      </section>

      {edit && (
        <section id="new-assessment" aria-labelledby="new-assessment-h" className="flex scroll-mt-6 flex-col gap-3 rounded-3xl bg-white p-5 sm:p-6">
          <h2 id="new-assessment-h" className="font-display text-xl font-extrabold">{c.newAssessment}</h2>
          <form action={createAssessment} className="flex flex-col gap-3">
            <input type="hidden" name="classId" value={id} />
            <label className="flex flex-col gap-1.5 text-sm font-bold">{c.assessmentTitle}
              <input name="title" required maxLength={200} className={FIELD} />
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[2fr_1fr_1fr]">
              <label className="flex flex-col gap-1.5 text-sm font-bold">{t.reportCards.subject}
                <select name="subjectId" required className={FIELD}>
                  {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-bold">{t.reportCards.term}
                <select name="termId" required defaultValue={currentTerm?.id} className={FIELD}>
                  {termList.map((x) => <option key={x.id} value={x.id}>{t.reportCards.term} {x.number}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-bold">{c.date}
                <DateField name="date" required defaultValue={today} words={t.dates} />
              </label>
            </div>
            <SubmitButton className={`${PILL_PRIMARY} w-full sm:w-auto sm:self-start`}>{c.add}</SubmitButton>
          </form>
        </section>
      )}

      {isAdmin && !archived && termList.length > 0 && (
        <section aria-labelledby="publish-h" className="flex flex-col gap-3 rounded-3xl bg-white p-5 sm:p-6">
          <h2 id="publish-h" className="font-display text-xl font-extrabold">{t.reportCards.list}</h2>
          <form action={publishReportCards} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <input type="hidden" name="classId" value={id} />
            <label className="flex flex-col gap-1.5 text-sm font-bold">{t.reportCards.term}
              <select name="termId" required defaultValue={currentTerm?.id} className={`${FIELD} sm:w-40`}>
                {termList.map((x) => <option key={x.id} value={x.id}>{t.reportCards.term} {x.number}</option>)}
              </select>
            </label>
            <SubmitButton className={PILL_PRIMARY}>{c.publish}</SubmitButton>
            <Link href={`/report-cards?class=${id}`} className="inline-flex min-h-12 items-center font-bold text-primary-dark hover:underline sm:ml-auto">{c.seeReportCards} ›</Link>
          </form>
        </section>
      )}
    </main>
  );
}
