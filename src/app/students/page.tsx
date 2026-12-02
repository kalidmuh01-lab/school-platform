import Link from "next/link";
import { redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { searchTerm } from "@/lib/validate";

const PAGE_SIZE = 25;

export default async function StudentsPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const { supabase, tenant, roles } = await requireAccess();
  if (tenant.kind !== "school") redirect("/dashboard");
  const t = getDictionary(tenantLocale(tenant));
  const sp = await searchParams;
  const page = Math.max(0, Number.parseInt(sp.page ?? "0", 10) || 0);
  const q = searchTerm(sp.q);
  const isAdmin = roles.includes("school_admin");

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

  return (
    <main className="mx-auto flex min-h-dvh max-w-4xl flex-col gap-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t.students.title}</h1>
        {isAdmin && <Link href="/students/new" className="rounded bg-slate-900 px-3 py-2 text-sm font-medium text-white">{t.students.add}</Link>}
      </header>
      <form className="flex gap-2" role="search">
        <label className="sr-only" htmlFor="q">{t.students.search}</label>
        <input id="q" name="q" defaultValue={q ?? ""} placeholder={t.students.search} maxLength={50}
          className="flex-1 rounded border border-slate-400 p-2 text-base" />
        <button type="submit" className="rounded border border-slate-400 px-3">{t.students.searchButton}</button>
      </form>
      {students && students.length > 0 ? (
        <ul className="divide-y divide-slate-200 rounded border border-slate-300">
          {students.map((s) => (
            <li key={s.id}>
              <Link href={`/students/${s.id}`} className="flex justify-between gap-3 p-3 hover:bg-slate-50">
                <span>{s.last_name}, {s.first_name}</span>
                <span className="text-sm text-slate-600">{s.admission_number} · {t.students.statuses[s.status as "active" | "graduated" | "left"]}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-slate-600">{t.students.none}</p>
      )}
      {pages > 1 && (
        <nav className="flex items-center justify-between text-sm" aria-label={t.students.pages}>
          {page > 0 ? <Link href={href(page - 1)} className="underline">{t.students.previous}</Link> : <span />}
          <span>{page + 1} / {pages}</span>
          {page + 1 < pages ? <Link href={href(page + 1)} className="underline">{t.students.next}</Link> : <span />}
        </nav>
      )}
    </main>
  );
}
