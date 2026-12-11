import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { loadMemberLabels, memberLabel } from "@/lib/member-labels";
import { tenantLocale } from "@/lib/tenant";
import { UUID } from "@/lib/validate";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { LinkRow } from "@/components/Panel";
import { cardsForStudent } from "@/lib/report-cards";
import { classLabel } from "@/lib/class-label";
import { one } from "@/lib/rel";
import { linkGuardian, unlinkGuardian } from "../actions";
import { SubmitButton } from "@/components/SubmitButton";
import { PILL_PRIMARY_SM } from "@/components/Teaching";
import { formatIsoDate } from "@/lib/date-label";

export default async function StudentPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { supabase, tenant, roles } = await requireAccess();
  if (tenant.kind !== "school") redirect("/dashboard");
  const t = getDictionary(tenantLocale(tenant));
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  // Read with the user's session: another school's or another family's child is simply not found.
  const { data: s } = await supabase.from("students")
    .select("id, admission_number, first_name, last_name, date_of_birth, gender, status")
    .eq("id", id).eq("school_id", tenant.schoolId).maybeSingle();
  if (!s) notFound();
  await supabase.rpc("log_view", { p_table: "students", p_id: s.id });

  const cards = await cardsForStudent(supabase, tenant.schoolId, s.id);
  const today = new Date().toISOString().slice(0, 10);
  type EnrollClass = { id: string; name: string; grade_levels?: { name: string } | { name: string }[] | null; academic_years: { id: string; status: string } | { id: string; status: string }[] | null };
  type EnrollRow = { classes: EnrollClass | EnrollClass[] | null };
  type ResultRow = { id: string; grading_levels: { code: string } | { code: string }[] | null; assessments: { title: string; subjects: { name: string } | { name: string }[] | null } | { title: string; subjects: { name: string } | { name: string }[] | null }[] | null };
  const [{ data: enrollRows }, { data: marks }, { data: results }] = await Promise.all([
    supabase.from("enrollments").select("classes(id, name, grade_levels(name), academic_years(id, status))").eq("school_id", tenant.schoolId).eq("student_id", s.id).limit(10),
    supabase.from("attendance_records").select("date, status").eq("school_id", tenant.schoolId).eq("student_id", s.id).lte("date", today).order("date", { ascending: false }).limit(200),
    supabase.from("assessment_results").select("id, grading_levels(code), assessments(title, subjects(name))").eq("school_id", tenant.schoolId).eq("student_id", s.id).order("created_at", { ascending: false }).limit(5),
  ]);
  // One class per program per year, so a child can be in a school class and a madrasa class.
  const activeClasses = ((enrollRows ?? []) as unknown as EnrollRow[]).map((e) => one(e.classes))
    .filter((c): c is EnrollClass => one(c?.academic_years)?.status === "active");
  const activeClass = activeClasses[0] ?? null;
  const { data: term } = await supabase.from("terms").select("starts_on, ends_on")
    .eq("school_id", tenant.schoolId).lte("starts_on", today).gte("ends_on", today).maybeSingle();
  const termMarks = (marks ?? []).filter((m) => !term || m.date >= term.starts_on);
  const presentCount = termMarks.filter((m) => m.status === "present" || m.status === "late").length;
  const pct = termMarks.length ? Math.round((presentCount / termMarks.length) * 100) : null;
  const last10 = (marks ?? []).slice(0, 10).reverse();
  const todayMark = (marks ?? []).find((m) => m.date === today)?.status;
  const shownResults = (results ?? []) as unknown as ResultRow[];
  // R20: every grade shown here is a grade view.
  await Promise.all(shownResults.map((r) => supabase.rpc("log_view", { p_table: "assessment_results", p_id: r.id })));
  const sv = t.students.view;
  const dot: Record<string, string> = { present: "bg-green-300", late: "bg-amber-300", absent: "bg-red-300", excused: "bg-slate-300" };
  const isAdmin = roles.includes("school_admin");
  const hasError = (await searchParams).error === "forbidden";
  const { data: links } = isAdmin
    ? await supabase.from("student_guardians").select("id, relationship, parent_membership_id").eq("student_id", s.id)
    : { data: [] as { id: string; relationship: string; parent_membership_id: string }[] };
  const { data: parents } = isAdmin
    ? await supabase.from("memberships").select("id, user_id").eq("school_id", tenant.schoolId).eq("role", "parent").neq("status", "disabled").limit(200)
    : { data: [] as { id: string; user_id: string }[] };
  // Name, else the invite email (UI-REVIEW-2 item 1). Emails only reach a school admin with MFA.
  const labels = await loadMemberLabels(supabase, tenant.schoolId, parents ?? []);
  const nameByMembership = new Map((parents ?? []).map((p) => [p.id, memberLabel(labels.get(p.id))]));

  const statusTone = todayMark === "present" ? "bg-green-50 text-green-800" : todayMark === "late" ? "bg-amber-50 text-amber-900"
    : todayMark ? "bg-red-50 text-red-800" : "bg-slate-100 text-slate-700";

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4 sm:p-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-3xl font-black">{s.first_name} {s.last_name}</h1>
        <p className="text-slate-600">{activeClass?.name ? `${classLabel(activeClass.name, activeClass.grade_levels)} · ` : ""}{s.admission_number}</p>
      </header>
      {hasError && <p role="alert" className="rounded-2xl bg-red-50 p-3 text-sm text-red-800">{t.students.errors.forbidden}</p>}

      {activeClasses.length > 0 && (
        <nav aria-label={t.timetable.title} className="flex flex-col rounded-3xl bg-slate-50 px-5 py-2">
          {activeClasses.map((c) => (
            <LinkRow key={c.id} href={`/classes/${c.id}/timetable`} icon="timetable"
              label={activeClasses.length > 1 ? `${t.timetable.title} · ${classLabel(c.name, c.grade_levels)}` : t.timetable.title}
              hint={t.timetable.hint} />
          ))}
        </nav>
      )}

      <div className={`flex items-center gap-3 rounded-3xl px-5 py-4 ${statusTone}`}>
        <Icon name="check" className="size-7 shrink-0" />
        <span className="flex flex-col">
          <span className="font-bold">{sv.today}: {todayMark ? t.classes.statuses[todayMark as "present" | "absent" | "late" | "excused"] : sv.notMarked}</span>
        </span>
      </div>

      <section aria-labelledby="att-h" className="flex flex-col gap-3 rounded-3xl bg-slate-50 p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="att-h" className="font-display text-lg font-extrabold">{sv.attendanceTerm}</h2>
          <span className="font-display text-3xl font-black text-slate-900">{pct === null ? "–" : `${pct}%`}</span>
        </div>
        {last10.length > 0 && (
          <>
            <ol aria-label={sv.last10} className="grid grid-cols-10 gap-1">
              {last10.map((m) => (
                <li key={m.date} className={`h-7 rounded-lg ${dot[m.status] ?? "bg-slate-200"}`}>
                  <span className="sr-only">{m.date}: {t.classes.statuses[m.status as "present" | "absent" | "late" | "excused"] ?? m.status}</span>
                </li>
              ))}
            </ol>
            <p className="flex flex-wrap gap-x-4 text-sm text-slate-600">
              <span>{sv.last10}</span>
              {(["present", "late", "absent"] as const).map((k) => (
                <span key={k}>{last10.filter((m) => m.status === k).length} {t.classes.statuses[k].toLowerCase()}</span>
              ))}
            </p>
          </>
        )}
      </section>

      <section aria-labelledby="res-h" className="flex flex-col gap-2 rounded-3xl bg-slate-50 p-5">
        <h2 id="res-h" className="font-display text-lg font-extrabold">{sv.latestResults}</h2>
        {shownResults.length === 0 ? <p className="text-sm text-slate-600">{sv.noResults}</p> : (
          <ul className="flex flex-col gap-2">
            {shownResults.map((r) => {
              const a = one(r.assessments);
              const code = one(r.grading_levels)?.code ?? "–";
              return (
                <li key={r.id} className="flex items-center justify-between gap-3">
                  <span>{one(a?.subjects)?.name ?? ""}{a?.title ? ` · ${a.title}` : ""}</span>
                  <span className={`rounded-full px-3 py-0.5 text-sm font-bold ${code === "EE" ? "bg-green-50 text-green-800" : "bg-white text-slate-900"}`}>{code}</span>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-xs text-slate-600">{sv.levelsLegend}</p>
      </section>

      <section aria-labelledby="rc-h" className="flex flex-col gap-2 rounded-3xl bg-slate-50 p-5">
        <h2 id="rc-h" className="font-display text-lg font-extrabold">{t.reportCards.list}</h2>
        {cards.length ? (
          <ul className="flex flex-col gap-2">
            {/* Newest first, all alike: each row is the same kind of link. */}
            {[...cards].sort((a, b) => b.yearName.localeCompare(a.yearName, undefined, { numeric: true }) || b.termNumber - a.termNumber).map((c) => (
              <li key={c.id}>
                <Link href={`/report-cards/${c.id}`}
                  className="flex min-h-12 items-center justify-between gap-3 rounded-2xl border-2 border-slate-200 bg-white px-4 font-bold text-slate-900 hover:border-slate-300">
                  <span>{c.yearName} · {t.reportCards.term} {c.termNumber}<span className="sr-only"> · </span></span>
                  <span className={`shrink-0 rounded-full px-3 py-0.5 text-sm ${c.status === "published" ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-900"}`}>{t.reportCards.statuses[c.status]}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-slate-600">{t.reportCards.none}</p>}
      </section>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-3xl bg-slate-50 p-5 text-sm">
        <dt className="font-semibold">{t.students.admissionNumber}</dt><dd>{s.admission_number}</dd>
        <dt className="font-semibold">{t.students.dateOfBirth}</dt><dd>{formatIsoDate(s.date_of_birth, t.dates) ?? "-"}</dd>
        <dt className="font-semibold">{t.students.gender}</dt><dd>{s.gender ? t.students.genders[s.gender as "female" | "male"] : "-"}</dd>
        <dt className="font-semibold">{t.students.status}</dt><dd>{t.students.statuses[s.status as "active" | "graduated" | "left"]}</dd>
      </dl>
      {isAdmin && (
        <section className="flex flex-col gap-3 rounded-3xl bg-slate-50 p-5">
          <h2 className="font-display text-lg font-extrabold">{t.students.guardians}</h2>
          <ul className="flex flex-col gap-2">
            {(links ?? []).map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 text-sm">
                <span>{nameByMembership.get(l.parent_membership_id) ?? "-"} ({t.students.relationships[l.relationship as "mother" | "father" | "guardian" | "other"]})</span>
                <form action={unlinkGuardian}>
                  <input type="hidden" name="studentId" value={s.id} />
                  <input type="hidden" name="linkId" value={l.id} />
                  <SubmitButton className="min-h-11 rounded-full border-2 border-slate-200 bg-white px-4 font-bold hover:border-slate-300">{t.students.unlink}</SubmitButton>
                </form>
              </li>
            ))}
          </ul>
          <form action={linkGuardian} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <input type="hidden" name="studentId" value={s.id} />
            <label className="flex flex-1 flex-col gap-1 text-sm font-medium">{t.roles.parent}
              <select name="membershipId" required className="border-2 border-slate-200 px-3 text-base">
                {(parents ?? []).map((p) => <option key={p.id} value={p.id}>{nameByMembership.get(p.id)}</option>)}
              </select></label>
            <label className="flex flex-col gap-1 text-sm font-medium">{t.students.relationship}
              <select name="relationship" className="border-2 border-slate-200 px-3 text-base">
                {(["mother", "father", "guardian", "other"] as const).map((r) => <option key={r} value={r}>{t.students.relationships[r]}</option>)}
              </select></label>
            <SubmitButton className={PILL_PRIMARY_SM}>{t.students.link}</SubmitButton>
          </form>
        </section>
      )}
    </main>
  );
}
