import Link from "next/link";
import { SubmitButton } from "@/components/SubmitButton";
import { formatMinor, monthOf, monthRange } from "@/lib/money";
import { pageCount, pageParam, pageRange } from "@/lib/paging";
import { requirePlatformPage } from "../../ui";
import { Badge, box, field, Pager, secondary } from "../shared";

const SIZE = 50;
type Row = {
  affiliate_id: string; full_name: string; referral_code: string; status: string; currency: string;
  owed_minor: number; paid_minor: number; lines: number; total: number;
};

/** Per affiliate and currency: commission for school payments dated in one month. Paged on the server. */
export default async function AffiliateReportPage({ searchParams }: { searchParams: Promise<{ month?: string; page?: string }> }) {
  const { supabase, t } = await requirePlatformPage();
  const r = t.affiliates.report;
  const sp = await searchParams;
  const month = monthRange(sp.month) ? sp.month! : monthOf(new Date());
  const range = monthRange(month)!;
  const page = pageParam(sp.page);
  const [from] = pageRange(page, SIZE);
  const { data } = await supabase.rpc("affiliate_commission_totals", {
    p_from: range.from, p_to: range.to, p_affiliate: null, p_limit: SIZE, p_offset: from,
  });
  const rows = (data ?? []) as Row[];
  const pages = pageCount(rows[0]?.total ?? 0, SIZE);
  const link = (n: number) => `/platform/affiliates/report?${new URLSearchParams({ month, page: String(n) })}`;

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-col gap-2">
        <Link href="/platform/affiliates" className="text-sm underline">{t.affiliates.detail.back}</Link>
        <h1>{r.title}</h1>
        <p className="text-slate-600">{r.intro}</p>
      </header>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <form className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm font-medium">
            {r.month}
            <input type="month" name="month" defaultValue={month} min="2020-01" className={field} />
          </label>
          <SubmitButton className={secondary}>{r.show}</SubmitButton>
        </form>
        <a href={`/platform/affiliates/report/csv?month=${month}`} className={secondary} download>{r.csv}</a>
      </div>

      <section className={box} aria-label={r.title}>
        {rows.length === 0 ? <p className="text-slate-600">{r.empty}</p> : (
          <div className="overflow-x-auto">
            <table>
              <thead><tr>
                <th>{r.affiliate}</th><th>{r.currency}</th><th className="text-right">{r.owed}</th>
                <th className="text-right">{r.paid}</th><th className="text-right">{r.lines}</th><th />
              </tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={`${row.affiliate_id}-${row.currency}`}>
                    <td>
                      <span className="font-medium">{row.full_name}</span>{" "}
                      <span className="font-mono text-sm text-slate-600">{row.referral_code}</span>{" "}
                      {row.status !== "active" && <Badge value={row.status} t={t} />}
                    </td>
                    <td>{row.currency}</td>
                    <td className="whitespace-nowrap text-right font-semibold">{formatMinor(row.owed_minor, row.currency)}</td>
                    <td className="whitespace-nowrap text-right">{formatMinor(row.paid_minor, row.currency)}</td>
                    <td className="text-right">{row.lines}</td>
                    <td>
                      <Link href={`/platform/affiliates/${row.affiliate_id}?month=${month}#lines`} className="underline">{r.open}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <Pager page={page} pages={pages} href={link} label={r.title} t={t} />
    </main>
  );
}
