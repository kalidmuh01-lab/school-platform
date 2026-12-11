import Link from "next/link";
import { SubmitButton } from "@/components/SubmitButton";
import { Confirm } from "@/components/Confirm";
import { notFound } from "next/navigation";
import { inviteRedirect } from "@/lib/platform";
import { UUID } from "@/lib/validate";
import { changeSchoolStatus, inviteSchoolAdmin } from "../../actions";
import { SchoolAffiliateSection } from "../../affiliates/SchoolAffiliateSection";
import { DONES, FAILS, Notice, pick, requirePlatformPage, StatusBadge } from "../../ui";

type Admin = { membership_id: string; status: string; full_name: string; email: string };

export default async function SchoolPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; done?: string; aerror?: string; adone?: string; ppage?: string }>;
}) {
  const { supabase, t } = await requirePlatformPage();
  const s = t.platform.school;
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const sp = await searchParams;

  const { data: school } = await supabase.from("schools")
    .select("id, name, slug, status, leaving_requested_at, default_locale").eq("id", id).maybeSingle();
  if (!school) notFound();
  const [{ data: domain }, { data: adminRows }] = await Promise.all([
    supabase.from("school_domains").select("hostname").eq("school_id", id).eq("kind", "subdomain").order("created_at").limit(1).maybeSingle(),
    supabase.rpc("school_admin_list", { p_school: id }),
  ]);
  const admins = (adminRows ?? []) as Admin[];
  const seats = admins.filter((a) => a.status !== "disabled").length;
  const error = pick(sp.error, FAILS);
  const done = pick(sp.done, DONES);
  const deleteOn = school.leaving_requested_at
    ? new Date(new Date(school.leaving_requested_at).getTime() + 30 * 864e5).toISOString().slice(0, 10) : null;
  const statusLabel: Record<string, string> = { invited: s.invited, active: s.activeMember, disabled: s.disabled };
  const box = "flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:p-5";
  const siteUrl = domain ? inviteRedirect(domain.hostname, "").replace(/\/auth\/confirm$/, "/") : null;

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-col gap-2">
        <Link href="/platform/schools" className="text-sm underline">{s.back}</Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1>{school.name}</h1>
          <StatusBadge status={school.status} t={t} />
        </div>
        <p className="text-slate-600">{domain?.hostname ?? school.slug}</p>
        {school.status === "leaving" && deleteOn && <p className="font-medium text-red-800">{s.deletionOn.replace("{date}", deleteOn)}</p>}
      </header>
      {error && <Notice kind="error" text={t.platform.fail[error]} />}
      {done && <Notice kind="done" text={t.platform.done[done]} />}

      <section className={box} aria-labelledby="admins-title">
        <h2 id="admins-title">{s.admins}</h2>
        {admins.length === 0 ? <p className="text-slate-600">{s.noAdmins}</p> : (
          <div className="overflow-x-auto">
            <table>
              <tbody>
                {admins.map((a) => (
                  <tr key={a.membership_id}>
                    <td>{a.full_name || "-"}</td>
                    <td className="text-sm text-slate-600">{a.email}</td>
                    <td className="text-sm">{statusLabel[a.status] ?? a.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {seats < 2 && school.status !== "leaving" ? (
          <form action={inviteSchoolAdmin} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <input type="hidden" name="schoolId" value={school.id} />
            <label className="flex flex-1 flex-col gap-1 text-sm font-medium">
              {s.email}
              <input name="email" type="email" required maxLength={320} className="rounded border border-slate-400 p-2 text-base" />
            </label>
            <SubmitButton className="rounded bg-primary px-4 py-2.5 font-medium text-white hover:bg-primary-dark">{s.invite}</SubmitButton>
          </form>
        ) : <p className="text-sm text-slate-600">{s.adminLimit}</p>}
      </section>

      <SchoolAffiliateSection supabase={supabase} t={t} schoolId={school.id} query={sp} />

      <section className={box} aria-labelledby="status-title">
        <h2 id="status-title">{s.actions}</h2>
        {school.status === "active" && (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-slate-600">{s.suspendHelp}</p>
            <Confirm action={changeSchoolStatus} label={s.suspend} question={t.app.areYouSure} className="inline-flex self-start rounded border border-amber-900/40 bg-amber-50 px-4 py-2 font-medium text-amber-900">
              <input type="hidden" name="schoolId" value={school.id} />
              <input type="hidden" name="action" value="suspend" />
            </Confirm>
          </div>
        )}
        {(school.status === "suspended" || school.status === "leaving") && (
          <form action={changeSchoolStatus} className="flex flex-col gap-2">
            <input type="hidden" name="schoolId" value={school.id} />
            <input type="hidden" name="action" value="reactivate" />
            <p className="text-sm text-slate-600">{s.reactivateHelp}</p>
            <SubmitButton className="self-start rounded bg-primary px-4 py-2 font-medium text-white">{s.reactivate}</SubmitButton>
          </form>
        )}
        {(school.status === "active" || school.status === "suspended") && (
          <form action={changeSchoolStatus} className="flex flex-col gap-2 border-t border-slate-200 pt-4">
            <input type="hidden" name="schoolId" value={school.id} />
            <input type="hidden" name="action" value="request_deletion" />
            <p className="text-sm text-slate-600">{s.deletionHelp}</p>
            <label className="flex flex-col gap-1 text-sm font-medium">
              {s.confirmDeletion.replace("{slug}", school.slug)}
              <input name="confirm" required autoComplete="off" className="rounded border border-slate-400 p-2 text-base sm:max-w-xs" />
            </label>
            <SubmitButton className="self-start rounded border border-red-300 bg-red-50 px-4 py-2 font-medium text-red-800">{s.requestDeletion}</SubmitButton>
          </form>
        )}
      </section>

      {siteUrl && school.status === "active" && <a href={siteUrl} className="text-sm underline">{s.open}</a>}
    </main>
  );
}
