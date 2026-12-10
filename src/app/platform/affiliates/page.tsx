import Link from "next/link";
import { SubmitButton } from "@/components/SubmitButton";
import { formatRate } from "@/lib/money";
import { pageCount, pageParam, pageRange } from "@/lib/paging";
import { searchTerm } from "@/lib/validate";
import { Notice, pick, requirePlatformPage } from "../ui";
import { AFF_FAILS, Badge, Pager, primary, secondary } from "./shared";

const SIZE = 50;
type Row = { id: string; full_name: string; referral_code: string; commission_rate: number | string; status: string };

export default async function AffiliatesPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; error?: string }> }) {
  const { supabase, t } = await requirePlatformPage();
  const a = t.affiliates;
  const sp = await searchParams;
  const q = searchTerm(sp.q);
  const page = pageParam(sp.page);
  const [from, to] = pageRange(page, SIZE);
  let query = supabase.from("affiliates").select("id, full_name, referral_code, commission_rate, status", { count: "exact" });
  if (q) {
    const code = q.toUpperCase().replace(/[^A-Z0-9]/g, "");
    query = code.length === 8 ? query.or(`full_name.ilike.%${q}%,referral_code.eq.${code}`) : query.ilike("full_name", `%${q}%`);
  }
  const { data, count } = await query.order("full_name").order("id").range(from, to);
  const rows = (data ?? []) as Row[];
  const pages = pageCount(count, SIZE);
  const error = pick(sp.error, AFF_FAILS);
  const link = (n: number) => `/platform/affiliates?${new URLSearchParams({ ...(q ? { q } : {}), page: String(n) })}`;

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1>{a.list.title}</h1>
          <p className="text-sm text-slate-600">{a.list.intro}</p>
          <p className="text-sm text-slate-600">{a.list.count.replace("{n}", String(count ?? 0))}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/platform/affiliates/report" className={secondary}>{a.list.report}</Link>
          <Link href="/platform/affiliates/new" className={primary}>{a.list.new}</Link>
        </div>
      </header>
      {error && <Notice kind="error" text={a.fail[error]} />}

      <form className="flex gap-2" role="search">
        <label className="sr-only" htmlFor="q">{a.list.search}</label>
        <input id="q" name="q" defaultValue={q ?? ""} placeholder={a.list.search} maxLength={50}
          className="min-w-0 flex-1 rounded border border-slate-400 p-2 text-base" />
        <SubmitButton className="rounded border border-slate-400 bg-white px-4">{a.list.searchButton}</SubmitButton>
      </form>

      {rows.length === 0 ? <p className="text-slate-600">{a.list.empty}</p> : (
        <div className="overflow-x-auto">
          <table>
            <thead><tr>
              <th>{a.list.name}</th><th>{a.list.code}</th><th className="text-right">{a.list.rate}</th><th>{a.list.status}</th>
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`/platform/affiliates/${r.id}`} className="font-medium underline">{r.full_name}</Link></td>
                  <td className="font-mono text-sm">{r.referral_code}</td>
                  <td className="text-right">{formatRate(r.commission_rate)}</td>
                  <td><Badge value={r.status} t={t} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} pages={pages} href={link} label={a.list.title} t={t} />
    </main>
  );
}
