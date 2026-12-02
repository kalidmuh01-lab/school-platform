import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { UUID } from "@/lib/validate";
import { fetchAll } from "@/lib/paging";

type Card = {
  id: string; student_id: string; term_id: string; status: "draft" | "published";
  teacher_comment: string | null; published_at: string | null; pdf_path: string | null;
  students: { first_name: string; last_name: string; admission_number: string } | null;
  terms: { number: number; academic_years: { name: string } | null } | null;
};
type Result = {
  id: string; score: number | null; comment: string | null;
  assessments: { title: string; subjects: { name: string } | null } | null;
  grading_levels: { code: string; label_en: string; label_sw: string; sort_order: number } | null;
};

export default async function ReportCardPage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase, tenant } = await requireAccess();
  if (tenant.kind !== "school") redirect("/dashboard");
  const locale = tenantLocale(tenant);
  const t = getDictionary(locale);
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  // Read with the user's session: drafts, other families and other schools are simply not found.
  const { data } = await supabase.from("report_cards")
    .select("id, student_id, term_id, status, teacher_comment, published_at, pdf_path, students(first_name, last_name, admission_number), terms(number, academic_years(name))")
    .eq("id", id).eq("school_id", tenant.schoolId).maybeSingle();
  const card = data as unknown as Card | null;
  if (!card) notFound();
  await supabase.rpc("log_view", { p_table: "report_cards", p_id: card.id });

  // R4: a report card must never drop results silently: read every page.
  const { rows, cut } = await fetchAll((from, to) => supabase.from("assessment_results")
    .select("id, score, comment, assessments!inner(title, term_id, subjects(name)), grading_levels(code, label_en, label_sw, sort_order)")
    .eq("school_id", tenant.schoolId).eq("student_id", card.student_id).eq("assessments.term_id", card.term_id)
    .order("id").range(from, to));
  const results = rows as unknown as Result[];
  const r = t.reportCards;

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-4 p-4 sm:p-6">
      <header className="flex flex-col gap-1">
        <p className="text-sm text-slate-600">{tenant.name}</p>
        <h1 className="text-2xl font-semibold">{r.title}: {card.students?.first_name} {card.students?.last_name}</h1>
        <p className="text-sm text-slate-700">
          {card.students?.admission_number} · {card.terms?.academic_years?.name} · {r.term} {card.terms?.number}
          {" · "}<span data-testid="card-status">{r.statuses[card.status]}</span>
        </p>
      </header>
      {cut && <p role="status" className="rounded bg-amber-50 p-2 text-amber-900">{t.classes.listCut}</p>}
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{r.results}</h2>
        {results.length ? (
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b border-slate-300"><th className="py-2">{r.subject}</th><th>{r.assessment}</th><th>{r.level}</th></tr></thead>
            <tbody>
              {results.map((x) => (
                <tr key={x.id} className="border-b border-slate-200">
                  <td className="py-2">{x.assessments?.subjects?.name ?? "-"}</td>
                  <td>{x.assessments?.title ?? "-"}</td>
                  <td>{x.grading_levels ? `${x.grading_levels.code} (${locale === "sw" ? x.grading_levels.label_sw : x.grading_levels.label_en})` : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="text-slate-600">{r.noResults}</p>}
      </section>
      <section className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">{r.comment}</h2>
        <p>{card.teacher_comment || "-"}</p>
      </section>
      {card.pdf_path && (
        <a href={`/report-cards/${card.id}/pdf`} className="self-start rounded bg-slate-900 px-3 py-2 text-sm font-medium text-white">{r.download}</a>
      )}
      <Link href={`/students/${card.student_id}`} className="text-sm underline">{r.back}</Link>
    </main>
  );
}
