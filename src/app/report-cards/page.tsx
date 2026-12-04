import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { Initials, Notice, Pager } from "@/components/Teaching";
import { requireAccess } from "@/lib/session";
import { one } from "@/lib/rel";
import { tenantLocale } from "@/lib/tenant";
import { pageCount, pageParam, pageRange } from "@/lib/paging";
import { UUID } from "@/lib/validate";

const PAGE_SIZE = 50;

/**
 * Report cards of one class: one row per student, one pill per term. Read with the user's own
 * session, so RLS decides which students and cards appear (parents: published cards of their own
 * children only). Opening a card is audited on the card page; this list shows statuses only.
 */
export default async function ReportCardsPage({ searchParams }: { searchParams: Promise<{ class?: string; page?: string }> }) {
  const { supabase, tenant } = await requireAccess();
  if (tenant.kind !== "school") redirect("/dashboard");
  const t = getDictionary(tenantLocale(tenant));
  const r = t.reportCards;
  const sp = await searchParams;
  const classId = sp.class ?? "";
  if (!UUID.test(classId)) redirect("/classes");
  const page = pageParam(sp.page);

  const { data: cls } = await supabase.from("classes")
    .select("id, name, academic_year_id, academic_years(name), grade_levels(name)")
    .eq("school_id", tenant.schoolId).eq("id", classId).maybeSingle();
  if (!cls) notFound();
  const [from, to] = pageRange(page, PAGE_SIZE);
  const [{ data: terms }, { data: studentRows, count }] = await Promise.all([
    supabase.from("terms").select("id, number").eq("school_id", tenant.schoolId).eq("academic_year_id", cls.academic_year_id).order("number"),
    supabase.from("students")
      .select("id, first_name, last_name, admission_number, enrollments!inner(class_id)", { count: "exact" })
      .eq("school_id", tenant.schoolId).eq("enrollments.class_id", classId)
      .order("last_name").order("first_name").order("id")
      .range(from, to),
  ]);
  const students = studentRows ?? [];
  const termList = terms ?? [];
  const { data: cards } = students.length && termList.length
    ? await supabase.from("report_cards").select("id, student_id, term_id, status")
      .eq("school_id", tenant.schoolId).in("student_id", students.map((s) => s.id)).in("term_id", termList.map((x) => x.id))
      .limit(PAGE_SIZE * termList.length)
    : { data: [] as { id: string; student_id: string; term_id: string; status: string }[] };
  const cardFor = new Map((cards ?? []).map((c) => [`${c.student_id}:${c.term_id}`, c]));
  const pages = pageCount(count, PAGE_SIZE);
  const level = one(cls.grade_levels)?.name ?? "";
  const className = level ? `${level} ${cls.name}` : cls.name;
  const published = (cards ?? []).filter((c) => c.status === "published").length;
  const drafts = (cards ?? []).length - published;

  return (
    <main className="board mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
      <header className="flex flex-col gap-3">
        <Link href={`/classes/${classId}`} className="self-start text-sm font-bold text-primary-dark hover:underline">‹ {className}</Link>
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-3xl font-black">{r.list}</h1>
          <p className="flex flex-wrap items-center gap-2 text-slate-600">
            <span>{className} · {one(cls.academic_years)?.name}</span>
            {published > 0 && <span className="rounded-full bg-green-50 px-3 py-0.5 text-sm font-bold text-green-800">{published} {r.statuses.published.toLowerCase()}</span>}
            {drafts > 0 && <span className="rounded-full bg-amber-50 px-3 py-0.5 text-sm font-bold text-amber-900">{drafts} {r.statuses.draft.toLowerCase()}</span>}
          </p>
        </div>
      </header>
      {termList.length === 0 && <Notice tone="warn">{r.noTerms}</Notice>}
      <section aria-label={r.list} className="flex flex-col gap-3 rounded-3xl bg-white p-5 sm:p-6">
        {students.length === 0 ? <p className="text-slate-600">{t.classes.noStudents}</p> : (
          <ul className="flex flex-col gap-2">
            {students.map((s) => (
              <li key={s.id} className="flex flex-col gap-3 rounded-2xl bg-slate-50 px-3 py-3 sm:flex-row sm:items-center">
                <Link href={`/students/${s.id}`} className="flex min-w-0 flex-1 items-center gap-3 hover:underline">
                  <Initials first={s.first_name} last={s.last_name} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-bold">{s.last_name}, {s.first_name}</span>
                    <span className="text-sm text-slate-600">{s.admission_number}</span>
                  </span>
                </Link>
                <span className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
                  {termList.map((term) => {
                    const card = cardFor.get(`${s.id}:${term.id}`);
                    const text = `${r.term} ${term.number}`;
                    if (!card) {
                      return <span key={term.id} className="inline-flex min-h-11 items-center justify-center rounded-full border-2 border-dashed border-slate-200 px-3 text-center text-sm sm:px-4 font-semibold text-slate-600">{text}<span aria-hidden>&nbsp;· –</span><span className="sr-only"> · {r.noCard}</span></span>;
                    }
                    const pub = card.status === "published";
                    return (
                      <Link key={term.id} href={`/report-cards/${card.id}`}
                        className={`inline-flex min-h-11 items-center justify-center rounded-full px-3 py-1 text-center text-sm font-bold sm:px-4 hover:ring-2 hover:ring-slate-200 ${pub ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-900"}`}>
                        {text} · {r.statuses[pub ? "published" : "draft"]}
                      </Link>
                    );
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
        <Pager page={page} pages={pages} href={(p) => `/report-cards?class=${classId}&page=${p}`} labels={t.classes} />
      </section>
    </main>
  );
}
