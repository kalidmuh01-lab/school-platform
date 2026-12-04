import type { Dictionary } from "@/i18n";
import { AFFILIATE_STATUSES } from "@/lib/affiliates";
import { field } from "./shared";

export type AffiliateValues = {
  full_name: string; email: string | null; phone: string | null; ratePercent: string; status: string; payout_details: string | null;
};

/** Fields of the create and edit forms. The referral code is never a field: the database makes it. */
export function AffiliateFields({ t, values, withStatus }: { t: Dictionary; values?: AffiliateValues; withStatus: boolean }) {
  const f = t.affiliates.form;
  const label = "flex flex-col gap-1 font-medium";
  return (
    <>
      <label className={label}>
        {f.fullName}
        <input name="full_name" required minLength={2} maxLength={200} defaultValue={values?.full_name} className={field} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>
          {f.email}
          <input name="email" type="email" maxLength={320} defaultValue={values?.email ?? ""} className={field} />
        </label>
        <label className={label}>
          {f.phone}
          <input name="phone" type="tel" maxLength={20} pattern="\+?[0-9 ]{6,20}" defaultValue={values?.phone ?? ""} className={field} />
        </label>
      </div>
      <label className={label}>
        {f.rate}
        <input name="rate" inputMode="decimal" required pattern="\d{1,2}(\.\d{1,2})?" defaultValue={values?.ratePercent ?? "20"}
          aria-describedby="rate-help" className={`${field} sm:max-w-32`} />
        <span id="rate-help" className="text-sm font-normal text-slate-600">{f.rateHelp}</span>
      </label>
      {withStatus && (
        <label className={label}>
          {f.status}
          <select name="status" defaultValue={values?.status ?? "active"} aria-describedby="status-help" className={`${field} sm:max-w-xs`}>
            {AFFILIATE_STATUSES.map((s) => <option key={s} value={s}>{t.affiliates.status[s]}</option>)}
          </select>
          <span id="status-help" className="text-sm font-normal text-slate-600">{f.statusHelp}</span>
        </label>
      )}
      <label className={label}>
        {f.payoutDetails}
        <textarea name="payout_details" maxLength={500} rows={2} defaultValue={values?.payout_details ?? ""}
          aria-describedby="payout-help" className={field} />
        <span id="payout-help" className="text-sm font-normal text-slate-600">{f.payoutHelp}</span>
      </label>
    </>
  );
}
