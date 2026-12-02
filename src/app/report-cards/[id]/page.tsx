import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { loadCard } from "@/lib/report-cards";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { UUID } from "@/lib/validate";
import { publishCard, saveComment, unpublishCard } from "../actions";

const DONE = ["saved", "published", "unpublished"] as const;
const ERRORS = ["invalid_input", "forbidden"] as const;

export default async function ReportCardPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  const { supabase, tenant, roles } = await requireAccess();
  if (tenant.kind !== "school") redirect("/dashboard");
  const locale = tenantLocale(tenant);
  const t = getDictionary(locale);
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  // Read with the user's session: drafts, other families and other schools are simply not found.
  const loaded = await loadCard(supabase, tenant.schoolId, id);
  if (!loaded) notFound();
  const { card, results, cut } = loaded;
  await supabase.rpc("log_view", { p_table: "report_cards", p_id: card.id });

  const sp = await searchParams;
  const done = DONE.find((d) => d === sp.done);
  const error = ERRORS.find((e) => e === sp.error);
  const isAdmin = roles.includes("school_admin");
  // Staff see the forms; the database decides if this teacher may change this card.
  const isStaff = isAdmin || roles.includes("teacher");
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
      {done && <p role="status" className="rounded border border-green-300 bg-green-50 p-3 text-sm text-green-900">{r.done[done]}</p>}
      {error && <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{r.errors[error]}</p>}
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
        {isStaff && card.status === "draft" ? (
          <form action={saveComment} className="flex flex-col gap-2">
            <input type="hidden" name="cardId" value={card.id} />
            <label className="flex flex-col gap-1 text-sm font-medium">{r.edit}
              <textarea name="comment" defaultValue={card.teacher_comment ?? ""} maxLength={1000} rows={4}
                className="rounded border border-slate-400 p-2 text-base" /></label>
            <button type="submit" className="self-start rounded border border-slate-400 px-3 py-2 text-sm">{r.save}</button>
          </form>
        ) : <p>{card.teacher_comment || "-"}</p>}
      </section>
      <div className="flex flex-wrap gap-2">
        {card.status === "published" && card.pdf_path && (
          <a href={`/report-cards/${card.id}/pdf`} className="rounded bg-slate-900 px-3 py-2 text-sm font-medium text-white">{r.download}</a>
        )}
        {isAdmin && card.status === "draft" && (
          <form action={publishCard}><input type="hidden" name="cardId" value={card.id} />
            <button type="submit" className="rounded bg-slate-900 px-3 py-2 text-sm font-medium text-white">{r.publish}</button></form>
        )}
        {isAdmin && card.status === "published" && (
          <form action={unpublishCard}><input type="hidden" name="cardId" value={card.id} />
            <button type="submit" className="rounded border border-slate-400 px-3 py-2 text-sm">{r.unpublish}</button></form>
        )}
      </div>
      <Link href={`/students/${card.student_id}`} className="text-sm underline">{r.back}</Link>
    </main>
  );
}
