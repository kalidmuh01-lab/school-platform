import Link from "next/link";
import { SubmitButton } from "@/components/SubmitButton";
import { LEAD_STATUSES, isLeadStatus } from "@/lib/affiliate-portal";
import { Notice, pick, requirePlatformPage } from "../../ui";
import { updateLead } from "../portal-actions";
import { field, primary, secondary } from "../shared";

const FAILS = ["invalid_input", "forbidden", "failed"] as const;
type Row = {
  id: string; school_name: string; town: string; contact_name: string | null; contact_role: string | null;
  contact_phone: string | null; contact_email: string | null; student_count: number | null; note: string | null;
  status: string; admin_note: string | null; created_at: string; affiliate_id: string;
  affiliates: { full_name: string } | null;
};

/** Schools that affiliates registered. The super admin follows up and sets the status. */
export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ status?: string; error?: string; done?: string }> }) {
  const { supabase, t } = await requirePlatformPage();
  const l = t.affiliateLeads;
  const s = t.member.portal.leadStatus;
  const sp = await searchParams;
  const filter = sp.status && isLeadStatus(sp.status) ? sp.status : null;
  let query = supabase.from("affiliate_school_leads")
    .select("id, school_name, town, contact_name, contact_role, contact_phone, contact_email, student_count, note, status, admin_note, created_at, affiliate_id, affiliates(full_name)");
  if (filter) query = query.eq("status", filter);
  const { data } = await query.order("created_at", { ascending: false }).limit(200);
  const rows = (data ?? []) as unknown as Row[];
  const error = pick(sp.error, FAILS);

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1>{l.title}</h1>
          <p className="text-sm text-slate-600">{l.intro}</p>
        </div>
        <Link href="/platform/affiliates/applications" className={secondary}>{t.affiliateApplications.nav}</Link>
      </header>
      {error && <Notice kind="error" text={l.fail[error]} />}
      {sp.done === "saved" && <Notice kind="done" text={l.done.saved} />}

      <nav aria-label={l.filter} className="flex flex-wrap gap-2 text-sm">
        <Link href="/platform/affiliates/leads" aria-current={filter ? undefined : "page"} className={filter ? "underline" : "font-semibold"}>{l.all}</Link>
        {LEAD_STATUSES.map((st) => (
          <Link key={st} href={`/platform/affiliates/leads?status=${st}`} aria-current={filter === st ? "page" : undefined}
            className={filter === st ? "font-semibold" : "underline"}>{s[st]}</Link>
        ))}
      </nav>

      {rows.length === 0 ? <p className="text-slate-600">{l.empty}</p> : (
        <ul className="flex flex-col gap-4">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-2 rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-lg font-semibold">{r.school_name} · {r.town}</p>
                <p className="text-sm text-slate-600">
                  {l.affiliate}: <Link href={`/platform/affiliates/${r.affiliate_id}`} className="underline">{r.affiliates?.full_name ?? "?"}</Link>
                  {" · "}{l.date} {r.created_at.slice(0, 10)}
                </p>
              </div>
              <p className="text-sm">
                <span className="font-medium">{l.contact}:</span>{" "}
                {[r.contact_name, r.contact_role, r.contact_phone, r.contact_email].filter(Boolean).join(" · ") || "-"}
                {r.student_count ? ` · ${l.students}: ${r.student_count}` : ""}
              </p>
              {r.note && <p className="text-sm whitespace-pre-line">{r.note}</p>}
              <form action={updateLead} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="leadId" value={r.id} />
                <input type="hidden" name="filter" value={filter ?? ""} />
                <label className="flex flex-col gap-1 text-sm font-medium">{l.status}
                  <select name="status" defaultValue={r.status} className={field}>
                    {LEAD_STATUSES.map((st) => <option key={st} value={st}>{s[st]}</option>)}
                  </select>
                </label>
                <label className="flex min-w-60 flex-1 flex-col gap-1 text-sm font-medium">{l.note}
                  <input name="admin_note" defaultValue={r.admin_note ?? ""} maxLength={1000} className={field} />
                </label>
                <SubmitButton className={primary}>{l.save}</SubmitButton>
              </form>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
