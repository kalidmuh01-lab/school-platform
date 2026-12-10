import Link from "next/link";
import { SubmitButton } from "@/components/SubmitButton";
import { pageCount, pageRange, pageParam } from "@/lib/paging";
import { searchTerm } from "@/lib/validate";
import { FAILS, Notice, pick, requirePlatformPage, StatusBadge } from "../ui";

const SIZE = 50;
type Row = { id: string; name: string; slug: string; status: string; hostname: string | null; students: number; admins: number; total: number };

export default async function SchoolsPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; error?: string }> }) {
  const { supabase, t } = await requirePlatformPage();
  const p = t.platform;
  const sp = await searchParams;
  const q = searchTerm(sp.q);
  const page = pageParam(sp.page);
  const [from] = pageRange(page, SIZE);
  const { data } = await supabase.rpc("school_overview", { p_search: q, p_limit: SIZE, p_offset: from });
  const rows = (data ?? []) as Row[];
  const total = rows[0]?.total ?? 0;
  const pages = pageCount(total, SIZE);
  const error = pick(sp.error, FAILS);
  const link = (n: number) => `/platform/schools?${new URLSearchParams({ ...(q ? { q } : {}), page: String(n) })}`;

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1>{p.schools.title}</h1>
          <p className="text-sm text-slate-600">{p.schools.count.replace("{n}", String(total))}</p>
        </div>
        <Link href="/platform/schools/new" className="rounded bg-primary px-4 py-2.5 font-medium text-white hover:bg-primary-dark">{p.schools.new}</Link>
      </header>
      {error && <Notice kind="error" text={p.fail[error]} />}

      <form className="flex gap-2" role="search">
        <label className="sr-only" htmlFor="q">{p.schools.search}</label>
        <input id="q" name="q" defaultValue={q ?? ""} placeholder={p.schools.search} maxLength={50}
          className="min-w-0 flex-1 rounded border border-slate-400 p-2 text-base" />
        <SubmitButton className="rounded border border-slate-400 bg-white px-4">{p.schools.searchButton}</SubmitButton>
      </form>

      {rows.length === 0 ? <p className="text-slate-600">{p.schools.empty}</p> : (
        <div className="overflow-x-auto">
          <table>
            <thead><tr>
              <th>{p.schools.name}</th><th>{p.schools.address}</th><th>{p.schools.status}</th>
              <th className="text-right">{p.schools.students}</th><th className="text-right">{p.schools.admins}</th>
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`/platform/schools/${r.id}`} className="font-medium underline">{r.name}</Link></td>
                  <td className="text-sm text-slate-600">{r.hostname ?? r.slug}</td>
                  <td><StatusBadge status={r.status} t={t} /></td>
                  <td className="text-right">{r.students}</td>
                  <td className="text-right">{r.admins}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <nav className="flex items-center justify-between text-sm" aria-label={p.schools.title}>
          {page > 0 ? <Link href={link(page - 1)} className="underline">{p.schools.previous}</Link> : <span />}
          <span>{page + 1} / {pages}</span>
          {page + 1 < pages ? <Link href={link(page + 1)} className="underline">{p.schools.next}</Link> : <span />}
        </nav>
      )}
    </main>
  );
}
