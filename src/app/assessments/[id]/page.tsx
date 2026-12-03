import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { one } from "@/lib/rel";
import { tenantLocale } from "@/lib/tenant";
import { UUID } from "@/lib/validate";
import { fetchAll } from "@/lib/paging";
import { saveResults } from "@/app/classes/actions";
import { levelsForClass } from "@/lib/grading";

export default async function AssessmentPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { supabase, tenant } = await requireAccess();
  if (tenant.kind !== "school") redirect("/dashboard");
  const locale = tenantLocale(tenant);
  const t = getDictionary(locale);
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();
  const { data: a } = await supabase.from("assessments").select("id, title, date, class_id, subjects(name), classes(name)")
    .eq("school_id", tenant.schoolId).eq("id", id).maybeSingle();
  if (!a) notFound();
  // R20: every view of grades is audited (one row per opened assessment).
  await supabase.rpc("log_view", { p_table: "assessments", p_id: a.id });
  // R4: read every row in .range() pages; if the cap is hit the page says so.
  const [{ rows: enrolled, cut: cutA }, { rows: results, cut: cutB }, levels] = await Promise.all([
    fetchAll((from, to) => supabase.from("enrollments").select("student_id, students(id, first_name, last_name)").eq("class_id", a.class_id).order("student_id").range(from, to)),
    fetchAll((from, to) => supabase.from("assessment_results").select("student_id, grading_level_id, score").eq("assessment_id", id).order("student_id").range(from, to)),
    levelsForClass(supabase, tenant.schoolId, a.class_id),
  ]);
  const cut = cutA || cutB;
  const byStudent = new Map(results.map((r) => [r.student_id, r]));
  const students = enrolled.flatMap((e) => { const s = one(e.students); return s ? [s] : []; })
    .sort((x, y) => x.last_name.localeCompare(y.last_name));

  return (
    <main className="mx-auto flex min-h-dvh max-w-4xl flex-col gap-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{a.title} <span className="text-base font-normal text-slate-600">{one(a.subjects)?.name} · {one(a.classes)?.name} · {a.date}</span></h1>
        <Link href={`/classes/${a.class_id}/grades`} className="text-sm underline">{t.classes.back}</Link>
      </header>
      {sp.error && <p role="alert" className="rounded bg-red-50 p-2 text-red-800">{t.classes.error}</p>}
      {cut && <p role="status" className="rounded bg-amber-50 p-2 text-amber-900">{t.classes.listCut}</p>}
      {sp.saved && <p role="status" className="rounded bg-green-50 p-2 text-green-800">{t.classes.saved}</p>}
      {students.length === 0 ? <p className="text-slate-600">{t.classes.noStudents}</p> : (
        <form action={saveResults} className="flex flex-col gap-2">
          <input type="hidden" name="assessmentId" value={id} />
          {students.map((s) => {
            const r = byStudent.get(s.id);
            return (
              <div key={s.id} className="flex flex-col gap-1 rounded border border-slate-300 p-2 sm:flex-row sm:items-center sm:justify-between">
                <span>{s.last_name}, {s.first_name}</span>
                <span className="flex gap-2">
                  <label className="sr-only" htmlFor={`l_${s.id}`}>{t.reportCards.level}</label>
                  <select id={`l_${s.id}`} name={`l_${s.id}`} defaultValue={r?.grading_level_id ?? ""} className="rounded border border-slate-400 p-2">
                    <option value="">-</option>
                    {levels.map((l) => <option key={l.id} value={l.id}>{l.code} {locale === "so" ? l.label_so : l.label_en}</option>)}
                  </select>
                  <label className="sr-only" htmlFor={`p_${s.id}`}>{t.classes.score}</label>
                  <input id={`p_${s.id}`} name={`p_${s.id}`} type="number" min={0} max={100} step="0.5" placeholder="%"
                    defaultValue={r?.score ?? ""} className="w-20 rounded border border-slate-400 p-2" />
                </span>
              </div>
            );
          })}
          <button type="submit" className="self-start rounded bg-slate-900 px-3 py-2 text-sm font-medium text-white">{t.classes.save}</button>
        </form>
      )}
    </main>
  );
}
