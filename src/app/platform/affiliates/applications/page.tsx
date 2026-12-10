import Link from "next/link";
import { SubmitButton } from "@/components/SubmitButton";
import { Notice, pick, requirePlatformPage } from "../../ui";
import { approveApplication, rejectApplication } from "../portal-actions";
import { primary, secondary } from "../shared";

const FAILS = ["invalid_input", "forbidden", "not_new", "already_affiliate", "failed"] as const;
const DONES = ["approved", "rejected"] as const;
type Row = {
  id: string; full_name: string; email: string; phone: string | null; region: string | null; pitch: string | null;
  locale: string; status: "new" | "approved" | "rejected"; affiliate_id: string | null; created_at: string;
};

/** Member applications from the public website. Waiting ones first; approve sends a login. */
export default async function ApplicationsPage({ searchParams }: { searchParams: Promise<{ all?: string; error?: string; done?: string }> }) {
  const { supabase, t } = await requirePlatformPage();
  const a = t.affiliateApplications;
  const sp = await searchParams;
  const all = sp.all === "1";
  let query = supabase.from("affiliate_applications")
    .select("id, full_name, email, phone, region, pitch, locale, status, affiliate_id, created_at", { count: "exact" });
  if (!all) query = query.eq("status", "new");
  const { data, count } = await query.order("created_at", { ascending: false }).limit(200);
  const rows = (data ?? []) as Row[];
  const error = pick(sp.error, FAILS);
  const done = pick(sp.done, DONES);

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1>{a.title}</h1>
          <p className="text-sm text-slate-600">{a.intro}</p>
          {!all && <p className="text-sm text-slate-600">{a.waiting.replace("{n}", String(count ?? 0))}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/platform/affiliates/leads" className={secondary}>{t.affiliateLeads.nav}</Link>
          <Link href={all ? "/platform/affiliates/applications" : "/platform/affiliates/applications?all=1"} className={secondary}>
            {all ? a.showNew : a.showAll}
          </Link>
        </div>
      </header>
      {error && <Notice kind="error" text={a.fail[error]} />}
      {done && <Notice kind="done" text={a.done[done]} />}

      {rows.length === 0 ? <p className="text-slate-600">{a.empty}</p> : (
        <ul className="flex flex-col gap-4">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-2 rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-lg font-semibold">
                  {r.affiliate_id ? <Link href={`/platform/affiliates/${r.affiliate_id}`} className="underline">{r.full_name}</Link> : r.full_name}
                </p>
                <p className="text-sm text-slate-600">{a.date} {r.created_at.slice(0, 10)} · {a.statusLabels[r.status]} · {r.locale.toUpperCase()}</p>
              </div>
              <p className="text-sm"><span className="font-medium">{a.contact}:</span> {r.email}{r.phone ? ` · ${r.phone}` : ""}</p>
              {r.region && <p className="text-sm"><span className="font-medium">{a.region}:</span> {r.region}</p>}
              {r.pitch && <p className="text-sm whitespace-pre-line"><span className="font-medium">{a.pitch}:</span> {r.pitch}</p>}
              {r.status === "new" && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <form action={approveApplication}>
                    <input type="hidden" name="applicationId" value={r.id} />
                    <SubmitButton className={primary}>{a.approve}</SubmitButton>
                  </form>
                  <form action={rejectApplication}>
                    <input type="hidden" name="applicationId" value={r.id} />
                    <SubmitButton className={secondary}>{a.reject}</SubmitButton>
                  </form>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
