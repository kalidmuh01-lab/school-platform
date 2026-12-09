import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Avatar, Pager, Pill, type PillTone } from "@/components/ListBits";
import { getDictionary } from "@/i18n";
import { one } from "@/lib/rel";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { searchTerm } from "@/lib/validate";
import { SubmitButton } from "@/components/SubmitButton";

const PAGE_SIZE = 25;
type Status = "active" | "graduated" | "left";
const TONE: Record<Status, PillTone> = { active: "good", graduated: "info", left: "muted" };
type Year = { status: string };
type Named = { name: string };
type ClassRel = { name: string; grade_levels: Named | Named[] | null; academic_years: Year | Year[] | null };
type EnrollRow = { student_id: string; classes: ClassRel | ClassRel[] | null };

// Desktop: one grid for the column headings and every row, so they line up like a table.
// Phones: avatar, name with "admission · class" under it, and the status pill on the right.
const ROW = "grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 sm:grid-cols-[2.5rem_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_7.5rem]";

export default async function StudentsPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const { supabase, tenant, roles } = await requireAccess();
  if (tenant.kind !== "school") redirect("/dashboard");
  const t = getDictionary(tenantLocale(tenant));
  const sp = await searchParams;
  const page = Math.max(0, Number.parseInt(sp.page ?? "0", 10) || 0);
  const q = searchTerm(sp.q);
  const isAdmin = roles.includes("school_admin");
  const parentOnly = roles.includes("parent") && !isAdmin && !roles.includes("teacher");

  // RLS decides which students are visible (admin: all in school, parent: own children).
  let query = supabase.from("students")
    .select("id, admission_number, first_name, last_name, status", { count: "exact" })
    .eq("school_id", tenant.schoolId)
    .order("last_name").order("first_name").order("id")
    .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
  if (q) query = query.or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,admission_number.ilike.%${q}%`);
  const { data: students, count } = await query;
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const href = (p: number) => `/students?page=${p}${q ? `&q=${encodeURIComponent(q)}` : ""}`;

  // The class of the active year, only for the students on this page (also under RLS).
  const ids = (students ?? []).map((s) => s.id);
  const { data: enrollRows } = ids.length
    ? await supabase.from("enrollments").select("student_id, classes(name, grade_levels(name), academic_years(status))")
      .eq("school_id", tenant.schoolId).in("student_id", ids).limit(ids.length * 10)
    : { data: [] };
  const classOf = new Map<string, string>();
  for (const e of (enrollRows ?? []) as unknown as EnrollRow[]) {
    const c = one(e.classes);
    if (c && one(c.academic_years)?.status === "active") classOf.set(e.student_id, [one(c.grade_levels)?.name, c.name].filter(Boolean).join(" "));
  }
  const st = t.students;

  return (
    <main className="board mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="hero-title font-display text-3xl font-black sm:text-4xl">{parentOnly ? t.dashboard.myChildren : st.title}</h1>
          <p className="text-slate-600">{st.count.replace("{n}", String(count ?? 0))}</p>
        </div>
        {isAdmin && (
          <Link href="/students/new" className="bg-primary inline-flex min-h-11 items-center gap-2 font-bold text-white">
            <Icon name="plus" className="size-5" />{st.add}
          </Link>
        )}
      </header>

      {parentOnly && !q && (count ?? 0) === 0 ? (
        <p data-testid="no-children" className="flex items-start gap-3 rounded-3xl bg-white p-5 text-slate-700 sm:p-6">
          <Icon name="students" className="mt-0.5 size-5 shrink-0 text-primary-dark" />
          {t.dashboard.noChildrenLinked}
        </p>
      ) : (
      <section className="flex flex-col gap-4 rounded-3xl bg-white p-4 sm:p-6">
        <form className="flex gap-2" role="search">
          <label className="sr-only" htmlFor="q">{st.search}</label>
          <input id="q" name="q" type="search" defaultValue={q ?? ""} placeholder={st.search} maxLength={50}
            className="min-h-12 min-w-0 flex-1 rounded-full border-2 border-slate-200 bg-slate-50 px-5 text-base focus:border-primary focus:bg-white" />
          <SubmitButton className="min-h-12 shrink-0 rounded-full border-2 border-slate-200 bg-white px-5 font-bold text-slate-900 hover:border-slate-300">{st.searchButton}</SubmitButton>
        </form>

        {students && students.length > 0 ? (
          <div className="flex flex-col gap-2">
            <div aria-hidden className={`${ROW} hidden px-4 text-sm font-semibold text-slate-600 sm:grid`}>
              <span className="col-span-2">{st.colName}</span>
              <span>{st.admissionNumber}</span>
              <span>{st.colClass}</span>
              <span>{st.status}</span>
            </div>
            <ul className="flex flex-col gap-2">
              {students.map((s) => (
                <li key={s.id}>
                  <Link href={`/students/${s.id}`} className={`${ROW} group min-h-16 rounded-2xl bg-slate-50 px-4 py-2.5 hover:bg-primary-tint`}>
                    <Avatar names={[s.first_name, s.last_name]} />
                    <span className="flex min-w-0 flex-col sm:contents">
                      <span className="truncate font-bold text-slate-900 group-hover:underline">{s.last_name}, {s.first_name}</span>
                      <span className="flex min-w-0 gap-1.5 text-sm text-slate-600 sm:contents sm:text-base sm:text-slate-700">
                        <span className="tabular-nums">{s.admission_number}</span>
                        {classOf.has(s.id) ? (
                          <>
                            <span aria-hidden className="sm:hidden">·</span>
                            <span className="truncate">{classOf.get(s.id)}</span>
                          </>
                        ) : <span aria-hidden className="hidden sm:inline">–</span>}
                      </span>
                    </span>
                    <span><Pill tone={TONE[s.status as Status] ?? "muted"}>{st.statuses[s.status as Status]}</Pill></span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="rounded-2xl bg-slate-50 p-4 text-slate-600">{st.none}</p>
        )}

        <Pager page={page} pages={pages} href={href} label={st.pages} previous={st.previous} next={st.next} />
      </section>
      )}
    </main>
  );
}
