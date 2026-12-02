import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { one } from "@/lib/rel";
import { tenantLocale } from "@/lib/tenant";
import { classProgram } from "@/lib/grading";
import { UUID } from "@/lib/validate";
import { cutList } from "@/lib/paging";

const ASSESSMENT_LIMIT = 200;
import { createAssessment, publishReportCards } from "../../actions";

export default async function GradesPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; published?: string }>;
}) {
  const { supabase, tenant, roles } = await requireAccess();
  if (tenant.kind !== "school") redirect("/dashboard");
  const t = getDictionary(tenantLocale(tenant));
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();
  const { data: cls } = await supabase.from("classes").select("id, name, academic_year_id")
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
  const subjects = (allSubjects ?? []).filter((x) => x.program_id === null || x.program_id === program);
  // Default to the term we are in now, else the latest one that has started, else the first.
  const termList = terms ?? [];
  const currentTerm = termList.find((x) => x.starts_on <= today && today <= x.ends_on)
    ?? [...termList].reverse().find((x) => x.starts_on <= today) ?? termList[0];

  return (
    <main className="mx-auto flex min-h-dvh max-w-4xl flex-col gap-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t.classes.grades} · {cls.name}</h1>
        <Link href={`/classes/${id}`} className="text-sm underline">{t.classes.back}</Link>
      </header>
      {sp.error && <p role="alert" className="rounded bg-red-50 p-2 text-red-800">{t.classes.error}</p>}
      {sp.published && <p role="status" className="rounded bg-green-50 p-2 text-green-800">{t.classes.publishedOk}</p>}
      {cut && <p role="status" className="rounded bg-amber-50 p-2 text-amber-900">{t.classes.listCut}</p>}
      {assessments.length > 0 ? (
        <ul className="divide-y divide-slate-200 rounded border border-slate-300">
          {assessments.map((a) => (
            <li key={a.id}>
              <Link href={`/assessments/${a.id}`} className="flex justify-between gap-3 p-3 hover:bg-slate-50">
                <span>{a.title}</span>
                <span className="text-sm text-slate-600">{one(a.subjects)?.name} · {t.reportCards.term} {one(a.terms)?.number} · {a.date}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="text-slate-600">{t.classes.noAssessments}</p>}
      <form action={createAssessment} className="flex flex-col gap-2 rounded border border-slate-300 p-3">
        <h2 className="font-semibold">{t.classes.newAssessment}</h2>
        <input type="hidden" name="classId" value={id} />
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="flex flex-1 flex-col text-sm">{t.reportCards.subject}
            <select name="subjectId" required className="rounded border border-slate-400 p-2">
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col text-sm">{t.reportCards.term}
            <select name="termId" required defaultValue={currentTerm?.id} className="rounded border border-slate-400 p-2">
              {(terms ?? []).map((x) => <option key={x.id} value={x.id}>{x.number}</option>)}
            </select>
          </label>
          <label className="flex flex-col text-sm">{t.classes.date}
            <input type="date" name="date" required defaultValue={today} className="rounded border border-slate-400 p-2" />
          </label>
        </div>
        <label className="flex flex-col text-sm">{t.classes.assessmentTitle}
          <input name="title" required maxLength={200} className="rounded border border-slate-400 p-2 text-base" />
        </label>
        <button type="submit" className="self-start rounded bg-slate-900 px-3 py-2 text-sm font-medium text-white">{t.classes.add}</button>
      </form>
      {roles.includes("school_admin") && (terms ?? []).length > 0 && (
        <form action={publishReportCards} className="flex flex-col gap-2 rounded border border-slate-300 p-3 sm:flex-row sm:items-end">
          <input type="hidden" name="classId" value={id} />
          <label className="flex flex-col text-sm">{t.reportCards.term}
            <select name="termId" required defaultValue={currentTerm?.id} className="rounded border border-slate-400 p-2">
              {(terms ?? []).map((x) => <option key={x.id} value={x.id}>{x.number}</option>)}
            </select>
          </label>
          <button type="submit" className="rounded bg-slate-900 px-3 py-2 text-sm font-medium text-white">{t.classes.publish}</button>
        </form>
      )}
    </main>
  );
}
