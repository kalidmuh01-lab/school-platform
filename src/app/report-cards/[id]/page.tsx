import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { Icon } from "@/components/Icon";
import { FIELD, Initials, LevelPill, Notice, Pill, PILL_OUTLINE, PILL_PRIMARY } from "@/components/Teaching";
import { loadCard, type CardResult } from "@/lib/report-cards";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { UUID } from "@/lib/validate";
import { canEdit, myAssignments } from "@/lib/class-access";
import { publishCard, saveComment, unpublishCard } from "../actions";
import { BackLink } from "@/components/BackLink";
import { SubmitButton } from "@/components/SubmitButton";

const DONE = ["saved", "published", "unpublished"] as const;
const ERRORS = ["invalid_input", "forbidden"] as const;

export default async function ReportCardPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  const { supabase, tenant, roles, userId } = await requireAccess();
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
  const isTeacher = roles.includes("teacher");
  const r = t.reportCards;

  // Display only: show the comment form to admins and to teachers with edit access to the
  // student's class in this term's year, never in an archived year. The database decides the write.
  const { data: term } = await supabase.from("terms").select("academic_year_id, academic_years(status)")
    .eq("school_id", tenant.schoolId).eq("id", card.term_id).maybeSingle();
  const yearStatus = (Array.isArray(term?.academic_years) ? term.academic_years[0] : term?.academic_years)?.status;
  const archived = Boolean(term) && yearStatus !== "active";
  let teacherCanEdit = false;
  if (isTeacher && !isAdmin && term) {
    const { data: enr } = await supabase.from("enrollments").select("class_id")
      .eq("school_id", tenant.schoolId).eq("student_id", card.student_id).eq("academic_year_id", term.academic_year_id).limit(20);
    const classIds = (enr ?? []).map((e) => e.class_id);
    const mine = await myAssignments(supabase, tenant.schoolId, userId, classIds);
    teacherCanEdit = classIds.some((c) => canEdit(mine, c));
  }
  const canComment = !archived && card.status === "draft" && (isAdmin || teacherCanEdit);

  // Levels per subject, subjects in alphabetical order (the printed card groups them the same way).
  const bySubject = new Map<string, CardResult[]>();
  for (const x of results) {
    const key = x.assessments?.subjects?.name ?? "-";
    bySubject.set(key, [...(bySubject.get(key) ?? []), x]);
  }
  const subjects = [...bySubject.entries()].sort(([a], [b]) => a.localeCompare(b));
  const label = (l: { label_en: string; label_so: string }) => (locale === "so" ? l.label_so : l.label_en);
  const published = card.status === "published";

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-5 p-4 sm:p-6">
      <BackLink href={`/students/${card.student_id}`}>{r.back}</BackLink>
      {cut && <Notice tone="warn" role="status">{t.classes.listCut}</Notice>}
      {done && <Notice tone="good" role="status">{r.done[done]}</Notice>}
      {error && <Notice tone="bad" role="alert">{r.errors[error]}</Notice>}

      <article aria-labelledby="card-h" className="flex flex-col gap-5 rounded-3xl border-2 border-slate-200 p-5 sm:p-8">
        <header className="flex flex-col gap-4 border-b border-slate-200 pb-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-bold uppercase tracking-wide text-slate-600">{tenant.name}</p>
            <Pill tone={published ? "good" : "warn"} testId="card-status">{r.statuses[card.status]}</Pill>
          </div>
          <div className="flex items-center gap-4">
            <span className="hidden sm:block"><Initials first={card.students?.first_name ?? ""} last={card.students?.last_name ?? ""} /></span>
            <div className="flex flex-col gap-1">
              <h1 id="card-h" className="font-display text-3xl font-black">
                <span className="sr-only">{r.title}: </span>{card.students?.first_name} {card.students?.last_name}
              </h1>
              <p className="text-slate-600">
                {r.title} · {card.students?.admission_number} · {card.terms?.academic_years?.name} · {r.term} {card.terms?.number}
              </p>
            </div>
          </div>
        </header>

        <section aria-labelledby="results-h" className="flex flex-col gap-3">
          <h2 id="results-h" className="font-display text-xl font-extrabold">{r.results}</h2>
          {subjects.length ? (
            <ul className="flex flex-col divide-y divide-slate-200">
              {subjects.map(([subject, rows]) => (
                <li key={subject} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:gap-4">
                  <span className="font-bold sm:w-40 sm:shrink-0">{subject}</span>
                  <ul className="flex flex-1 flex-col gap-2">
                    {rows.map((x) => (
                      <li key={x.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <span className="min-w-32 flex-1 text-slate-700">{x.assessments?.title ?? "-"}</span>
                        {x.grading_levels
                          ? <LevelPill code={x.grading_levels.code} label={label(x.grading_levels)} index={x.grading_levels.sort_order - 1} />
                          : <Pill>–</Pill>}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          ) : <p className="text-slate-600">{r.noResults}</p>}
        </section>

        <section aria-labelledby="comment-h" className="flex flex-col gap-2">
          <h2 id="comment-h" className="font-display text-xl font-extrabold">{r.comment}</h2>
          {canComment ? (
            <form action={saveComment} className="flex flex-col gap-3">
              <input type="hidden" name="cardId" value={card.id} />
              <label className="flex flex-col gap-1.5 text-sm font-bold">{r.edit}
                <textarea name="comment" defaultValue={card.teacher_comment ?? ""} maxLength={1000} rows={4}
                  className={`${FIELD} py-3`} /></label>
              <SubmitButton className={`${PILL_OUTLINE} self-start`}>{r.save}</SubmitButton>
            </form>
          ) : <p className="rounded-2xl bg-slate-50 p-4 italic text-slate-800">{card.teacher_comment || "-"}</p>}
        </section>
      </article>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {published && card.pdf_path && (
          <a href={`/report-cards/${card.id}/pdf`} download className={PILL_PRIMARY}><Icon name="import" className="size-5" />{r.download}</a>
        )}
        {isAdmin && !archived && card.status === "draft" && (
          <form action={publishCard}><input type="hidden" name="cardId" value={card.id} />
            <SubmitButton className={`${PILL_PRIMARY} w-full sm:w-auto`}>{r.publish}</SubmitButton></form>
        )}
        {isAdmin && !archived && published && (
          <form action={unpublishCard}><input type="hidden" name="cardId" value={card.id} />
            <SubmitButton className={`${PILL_OUTLINE} w-full sm:w-auto`}>{r.unpublish}</SubmitButton></form>
        )}
      </div>
      {isAdmin && !archived && published && <p data-testid="republish-hint" className="text-sm text-slate-600">{r.republishHint}</p>}
    </main>
  );
}
