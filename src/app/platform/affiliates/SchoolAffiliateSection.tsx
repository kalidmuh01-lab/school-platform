import Link from "next/link";
import { SubmitButton } from "@/components/SubmitButton";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Dictionary } from "@/i18n";
import { CURRENCIES, formatMinor } from "@/lib/money";
import { pageCount, pageParam, pageRange } from "@/lib/paging";
import { Notice, pick } from "../ui";
import { DateField } from "@/components/DateField";
import {
  endSchoolReferral, recordSchoolPayment, removeSchoolReferral, reverseSchoolPayment, setSchoolReferral,
} from "./actions";
import { AFF_DONES, AFF_FAILS, Badge, box, field, Pager, primary, secondary } from "./shared";

const SIZE = 20;
type Payment = {
  id: string; amount_minor: number; currency: string; paid_on: string; period_label: string | null;
  reference: string | null; reverses_payment_id: string | null;
};
type Commission = { payment_id: string; amount_minor: number; currency: string; status: string };

/**
 * Platform school page: the referring affiliate and the payments the school made (recorded by hand).
 * Read with the super admin's own session; RLS returns nothing to anyone else.
 */
export async function SchoolAffiliateSection({ supabase, t, schoolId, query }: {
  supabase: SupabaseClient; t: Dictionary; schoolId: string;
  query: { aerror?: string; adone?: string; ppage?: string };
}) {
  const a = t.affiliates;
  const s = a.school;
  const today = new Date().toISOString().slice(0, 10);
  const page = pageParam(query.ppage);
  const [from, to] = pageRange(page, SIZE);

  const [{ data: referral }, payments] = await Promise.all([
    supabase.from("school_referrals").select("affiliate_id, referred_on, ended_on").eq("school_id", schoolId).maybeSingle(),
    supabase.from("school_payments").select("id, amount_minor, currency, paid_on, period_label, reference, reverses_payment_id", { count: "exact" })
      .eq("school_id", schoolId).order("paid_on", { ascending: false }).order("created_at", { ascending: false }).order("id").range(from, to),
  ]);
  const rows = (payments.data ?? []) as Payment[];
  const ids = rows.map((p) => p.id);
  const [{ data: affiliate }, { data: comms }, { data: reversals }] = await Promise.all([
    referral
      ? supabase.from("affiliates").select("id, full_name, referral_code, status").eq("id", referral.affiliate_id).maybeSingle()
      : Promise.resolve({ data: null }),
    ids.length
      ? supabase.from("affiliate_commissions").select("payment_id, amount_minor, currency, status").in("payment_id", ids)
      : Promise.resolve({ data: [] as Commission[] }),
    ids.length
      ? supabase.from("school_payments").select("reverses_payment_id").in("reverses_payment_id", ids)
      : Promise.resolve({ data: [] as { reverses_payment_id: string }[] }),
  ]);
  const commission = new Map(((comms ?? []) as Commission[]).map((c) => [c.payment_id, c]));
  const reversed = new Set(((reversals ?? []) as { reverses_payment_id: string }[]).map((r) => r.reverses_payment_id));
  const error = pick(query.aerror, AFF_FAILS);
  const done = pick(query.adone, AFF_DONES);
  const link = (n: number) => `/platform/schools/${schoolId}?ppage=${n}#affiliate`;
  const label = "flex flex-col gap-1 text-sm font-medium";

  return (
    <section id="affiliate" className={box} aria-labelledby="affiliate-title">
      <h2 id="affiliate-title">{s.title}</h2>
      {error && <Notice kind="error" text={a.fail[error]} />}
      {done && <Notice kind="done" text={a.done[done]} />}

      <div className="flex flex-col gap-2">
        <h3 className="font-semibold">{s.referral}</h3>
        {referral && affiliate ? (
          <p className="flex flex-wrap items-center gap-2">
            <Link href={`/platform/affiliates/${affiliate.id}`} className="font-medium underline">{affiliate.full_name}</Link>
            <span className="font-mono text-sm text-slate-600">{affiliate.referral_code}</span>
            {affiliate.status !== "active" && <Badge value={affiliate.status} t={t} />}
            <span className="text-sm text-slate-600">
              {s.since.replace("{date}", referral.referred_on)}
              {referral.ended_on && `, ${s.ended.replace("{date}", referral.ended_on)}`}
            </span>
          </p>
        ) : <p className="text-slate-600">{s.none}</p>}

        <form action={setSchoolReferral} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <input type="hidden" name="schoolId" value={schoolId} />
          <label className={label}>
            {s.code}
            <input name="code" required maxLength={12} autoComplete="off" className={`${field} font-mono uppercase`} />
          </label>
          <label className={label}>
            {s.referredOn}
            <DateField name="referred_on" required defaultValue={referral?.referred_on ?? today} max={today} describedBy="referred-help" words={t.dates} />
          </label>
          <SubmitButton className={referral ? secondary : primary}>{referral ? s.changeReferral : s.setReferral}</SubmitButton>
        </form>
        <p id="referred-help" className="text-sm text-slate-600">{s.referredHelp}</p>

        {referral && (
          <div className="flex flex-col gap-3 border-t border-slate-200 pt-3 sm:flex-row sm:items-end sm:justify-between">
            <form action={endSchoolReferral} className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <input type="hidden" name="schoolId" value={schoolId} />
              <label className={label}>
                {s.endOn}
                <DateField name="ended_on" required defaultValue={referral.ended_on ?? today} min={referral.referred_on} describedBy="end-help" words={t.dates} />
                <span id="end-help" className="font-normal text-slate-600">{s.endHelp}</span>
              </label>
              <SubmitButton className={secondary}>{s.endReferral}</SubmitButton>
            </form>
            <form action={removeSchoolReferral} className="flex flex-col gap-2">
              <input type="hidden" name="schoolId" value={schoolId} />
              <span className="text-sm text-slate-600">{s.remove}</span>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="confirm" value="yes" required /> {s.removeConfirm}
              </label>
              <SubmitButton className="self-start rounded border border-red-300 bg-red-50 px-4 py-2 font-medium text-red-800">{s.removeButton}</SubmitButton>
            </form>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 border-t border-slate-200 pt-4">
        <h3 className="font-semibold">{s.recordTitle}</h3>
        <p className="text-sm text-slate-600">{s.recordHelp}</p>
        <form action={recordSchoolPayment} className="grid gap-3 sm:grid-cols-3">
          <input type="hidden" name="schoolId" value={schoolId} />
          <label className={label}>
            {s.amount}
            <input name="amount" inputMode="decimal" required pattern="[0-9][0-9, ]*(\.[0-9]{1,2})?" maxLength={20} className={field} />
          </label>
          <label className={label}>
            {s.currency}
            <select name="currency" defaultValue="KES" className={field}>
              {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className={label}>
            {s.paidOn}
            <DateField name="paid_on" required defaultValue={today} max={today} min="2020-01-01" words={t.dates} />
          </label>
          <label className={`${label} sm:col-span-2`}>
            {s.period}
            <input name="period_label" maxLength={80} className={field} />
          </label>
          <label className={label}>
            {s.reference}
            <input name="reference" maxLength={120} className={field} />
          </label>
          <SubmitButton className={`${primary} sm:col-span-3 sm:justify-self-start`}>{s.record}</SubmitButton>
        </form>
      </div>

      <div className="flex flex-col gap-3 border-t border-slate-200 pt-4">
        <h3 className="font-semibold">{s.payments}</h3>
        {rows.length === 0 ? <p className="text-slate-600">{s.noPayments}</p> : (
          <div className="overflow-x-auto">
            <table>
              <thead><tr>
                <th>{s.date}</th><th className="text-right">{s.amount}</th><th>{s.reference}</th>
                <th className="text-right">{s.commission}</th><th />
              </tr></thead>
              <tbody>
                {rows.map((p) => {
                  const c = commission.get(p.id);
                  return (
                    <tr key={p.id}>
                      <td className="whitespace-nowrap">{p.paid_on}</td>
                      <td className="whitespace-nowrap text-right">
                        {formatMinor(p.amount_minor, p.currency)}
                        {p.reverses_payment_id && <span className="block text-sm text-slate-600">{s.reversal}</span>}
                      </td>
                      <td className="text-sm">{[p.period_label, p.reference].filter(Boolean).join(" · ")}</td>
                      <td className="whitespace-nowrap text-right">
                        {c ? <>{formatMinor(c.amount_minor, c.currency)} <Badge value={c.status} t={t} /></> : "-"}
                      </td>
                      <td>
                        {p.reverses_payment_id ? null : reversed.has(p.id) ? <span className="text-sm text-slate-600">{s.reversed}</span> : (
                          <details>
                            <summary className="cursor-pointer text-sm underline">{s.reverse}</summary>
                            <form action={reverseSchoolPayment} className="mt-2 flex max-w-xs flex-col gap-2">
                              <input type="hidden" name="schoolId" value={schoolId} />
                              <input type="hidden" name="paymentId" value={p.id} />
                              <span className="text-sm text-slate-600">{s.reverseHelp}</span>
                              <label className="flex items-center gap-2 text-sm">
                                <input type="checkbox" name="confirm" value="yes" required /> {s.reverseConfirm}
                              </label>
                              <SubmitButton className="self-start rounded border border-red-300 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-800">{s.reverse}</SubmitButton>
                            </form>
                          </details>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} pages={pageCount(payments.count, SIZE)} href={link} label={s.payments} t={t} />
      </div>
    </section>
  );
}
