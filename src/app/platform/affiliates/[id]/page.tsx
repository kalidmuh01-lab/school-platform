import Link from "next/link";
import { SubmitButton } from "@/components/SubmitButton";
import { notFound } from "next/navigation";
import { formatMinor, formatRate, monthOf, monthRange } from "@/lib/money";
import { pageCount, pageParam, pageRange } from "@/lib/paging";
import { UUID } from "@/lib/validate";
import { Notice, pick, requirePlatformPage } from "../../ui";
import { markCommissionsPaid, updateAffiliate } from "../actions";
import { AffiliateFields } from "../fields";
import { AFF_DONES, AFF_FAILS, Badge, box, field, Pager, primary, secondary } from "../shared";

const SIZE = 50;
type Total = { currency: string; owed_minor: number; paid_minor: number; lines: number };
type Line = {
  id: string; school_id: string; kind: string; base_amount_minor: number; amount_minor: number; currency: string;
  rate_used: number | string; payment_date: string; status: string; payout_reference: string | null;
};
type Referral = { school_id: string; referred_on: string; ended_on: string | null };

export default async function AffiliatePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ month?: string; cpage?: string; spage?: string; error?: string; done?: string }>;
}) {
  const { supabase, t } = await requirePlatformPage();
  const a = t.affiliates;
  const d = a.detail;
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const sp = await searchParams;

  const { data: aff } = await supabase.from("affiliates")
    .select("id, full_name, email, phone, referral_code, commission_rate, status, payout_details").eq("id", id).maybeSingle();
  if (!aff) notFound();

  const month = monthRange(sp.month) ? sp.month! : monthOf(new Date());
  const range = monthRange(month)!;
  const cpage = pageParam(sp.cpage);
  const spage = pageParam(sp.spage);
  const [cFrom, cTo] = pageRange(cpage, SIZE);
  const [sFrom, sTo] = pageRange(spage, SIZE);

  const [allTime, monthTotals, lines, referrals] = await Promise.all([
    supabase.rpc("affiliate_commission_totals", { p_from: null, p_to: null, p_affiliate: id, p_limit: 100, p_offset: 0 }),
    supabase.rpc("affiliate_commission_totals", { p_from: range.from, p_to: range.to, p_affiliate: id, p_limit: 100, p_offset: 0 }),
    supabase.from("affiliate_commissions")
      .select("id, school_id, kind, base_amount_minor, amount_minor, currency, rate_used, payment_date, status, payout_reference", { count: "exact" })
      .eq("affiliate_id", id).gte("payment_date", range.from).lt("payment_date", range.to)
      .order("payment_date").order("created_at").order("id").range(cFrom, cTo),
    supabase.from("school_referrals").select("school_id, referred_on, ended_on", { count: "exact" })
      .eq("affiliate_id", id).order("referred_on", { ascending: false }).order("id").range(sFrom, sTo),
  ]);
  const totals = (allTime.data ?? []) as Total[];
  const owedThisMonth = ((monthTotals.data ?? []) as Total[]).filter((r) => Number(r.owed_minor) !== 0);
  const lineRows = (lines.data ?? []) as Line[];
  const refRows = (referrals.data ?? []) as Referral[];
  const schoolIds = [...new Set([...lineRows.map((l) => l.school_id), ...refRows.map((r) => r.school_id)])];
  const { data: schools } = schoolIds.length
    ? await supabase.from("schools").select("id, name").in("id", schoolIds)
    : { data: [] as { id: string; name: string }[] };
  const schoolName = new Map((schools ?? []).map((s) => [s.id as string, s.name as string]));

  const error = pick(sp.error, AFF_FAILS);
  const done = pick(sp.done, AFF_DONES);
  const base = `/platform/affiliates/${id}`;
  const cLink = (n: number) => `${base}?${new URLSearchParams({ month, cpage: String(n), spage: String(spage) })}#lines`;
  const sLink = (n: number) => `${base}?${new URLSearchParams({ month, cpage: String(cpage), spage: String(n) })}#schools`;
  const percent = formatRate(aff.commission_rate).replace(/%$/, "");

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-col gap-2">
        <Link href="/platform/affiliates" className="text-sm underline">{d.back}</Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1>{aff.full_name}</h1>
          <Badge value={aff.status} t={t} />
        </div>
        <p className="text-slate-700">{d.rate}: <strong>{formatRate(aff.commission_rate)}</strong></p>
      </header>
      {error && <Notice kind="error" text={a.fail[error]} />}
      {done && <Notice kind="done" text={a.done[done]} />}

      <section className={box} aria-labelledby="code-title">
        <h2 id="code-title">{d.code}</h2>
        <p className="font-mono text-2xl tracking-widest">{aff.referral_code}</p>
        <p className="text-sm text-slate-600">{d.codeHelp}</p>
      </section>

      <section className={box} aria-labelledby="totals-title">
        <h2 id="totals-title">{d.totals}</h2>
        {totals.length === 0 ? <p className="text-slate-600">{d.noCommissions}</p> : (
          <dl className="grid gap-3 sm:grid-cols-2">
            {totals.map((r) => (
              <div key={r.currency} className="rounded-lg bg-slate-50 p-3">
                <dt className="text-sm text-slate-600">{d.owed}</dt>
                <dd className="text-lg font-semibold">{formatMinor(r.owed_minor, r.currency)}</dd>
                <dt className="mt-1 text-sm text-slate-600">{d.paid}</dt>
                <dd>{formatMinor(r.paid_minor, r.currency)}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      <section id="lines" className={box} aria-labelledby="lines-title">
        <h2 id="lines-title">{d.lines}</h2>
        <form className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm font-medium">
            {d.month}
            <input type="month" name="month" defaultValue={month} min="2020-01" className={field} />
          </label>
          <SubmitButton className={secondary}>{d.show}</SubmitButton>
        </form>
        {lineRows.length === 0 ? <p className="text-slate-600">{d.noLines}</p> : (
          <div className="overflow-x-auto">
            <table>
              <thead><tr>
                <th>{d.paymentDate}</th><th>{d.school}</th><th className="text-right">{d.payment}</th>
                <th className="text-right">{d.commission}</th><th>{a.list.status}</th><th>{d.payoutRef}</th>
              </tr></thead>
              <tbody>
                {lineRows.map((l) => (
                  <tr key={l.id}>
                    <td className="whitespace-nowrap">{l.payment_date}</td>
                    <td>
                      <Link href={`/platform/schools/${l.school_id}#affiliate`} className="underline">{schoolName.get(l.school_id) ?? "-"}</Link>
                      {l.kind === "clawback" && <span className="block text-sm text-slate-600">{d.clawback}</span>}
                    </td>
                    <td className="whitespace-nowrap text-right">{formatMinor(l.base_amount_minor, l.currency)}</td>
                    <td className="whitespace-nowrap text-right">
                      {formatMinor(l.amount_minor, l.currency)}
                      <span className="block text-sm text-slate-600">{formatRate(l.rate_used)}</span>
                    </td>
                    <td><Badge value={l.status} t={t} /></td>
                    <td className="text-sm">{l.payout_reference ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={cpage} pages={pageCount(lines.count, SIZE)} href={cLink} label={d.lines} t={t} />

        <div className="flex flex-col gap-2 border-t border-slate-200 pt-4">
          <h3 className="font-semibold">{d.markPaidTitle}</h3>
          {owedThisMonth.length === 0 ? <p className="text-sm text-slate-600">{d.nothingOwed}</p> : (
            <form action={markCommissionsPaid} className="flex flex-col gap-3">
              <input type="hidden" name="affiliateId" value={aff.id} />
              <input type="hidden" name="month" value={month} />
              <p className="text-sm text-slate-600">{d.markPaidHelp}</p>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <label className="flex flex-col gap-1 text-sm font-medium">
                  {d.currency}
                  <select name="currency" className={field}>
                    {owedThisMonth.map((r) => (
                      <option key={r.currency} value={r.currency}>{formatMinor(r.owed_minor, r.currency)}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-1 flex-col gap-1 text-sm font-medium">
                  {d.payoutReference}
                  <input name="payout_reference" required maxLength={120} className={field} />
                </label>
                <SubmitButton className={primary}>{d.markPaid}</SubmitButton>
              </div>
            </form>
          )}
        </div>
      </section>

      <section id="schools" className={box} aria-labelledby="schools-title">
        <h2 id="schools-title">{d.schools}</h2>
        {refRows.length === 0 ? <p className="text-slate-600">{d.noSchools}</p> : (
          <ul className="flex flex-col divide-y divide-slate-200">
            {refRows.map((r) => (
              <li key={r.school_id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                <Link href={`/platform/schools/${r.school_id}#affiliate`} className="font-medium underline">{schoolName.get(r.school_id) ?? "-"}</Link>
                <span className="text-sm text-slate-600">
                  {d.since.replace("{date}", r.referred_on)}
                  {r.ended_on && ` · ${d.endedOn.replace("{date}", r.ended_on)}`}
                </span>
              </li>
            ))}
          </ul>
        )}
        <Pager page={spage} pages={pageCount(referrals.count, SIZE)} href={sLink} label={d.schools} t={t} />
      </section>

      <details className={box}>
        <summary className="cursor-pointer font-semibold">{a.form.edit}</summary>
        <form action={updateAffiliate} className="mt-3 flex flex-col gap-5">
          <input type="hidden" name="affiliateId" value={aff.id} />
          <AffiliateFields t={t} withStatus values={{
            full_name: aff.full_name, email: aff.email, phone: aff.phone, ratePercent: percent,
            status: aff.status, payout_details: aff.payout_details,
          }} />
          <SubmitButton className={`${primary} self-start`}>{a.form.save}</SubmitButton>
        </form>
      </details>
    </main>
  );
}
