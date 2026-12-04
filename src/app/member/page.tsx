import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/marketing/SiteHeader";
import { SiteFooter } from "@/components/marketing/SiteFooter";
import { Alert, LangSwitch, button, card, input, label, memberLocale } from "@/components/member/shared";
import { getDictionary, type Dictionary } from "@/i18n";
import { isLeadStatus } from "@/lib/affiliate-portal";
import { rootDomain } from "@/lib/env";
import { formatMinor, formatRate } from "@/lib/money";
import { currentUser } from "@/lib/session";
import { getTenant } from "@/lib/tenant-server";
import { addSchoolLead } from "./actions";

const SIGN_IN_ERRORS = ["invalid", "too_many"] as const;
const LEAD_ERRORS = ["invalid_input", "taken", "too_many", "not_active", "failed"] as const;

type Search = Promise<{ lang?: string; error?: string; done?: string }>;
type Affiliate = { full_name: string; referral_code: string; commission_rate: string | number; status: string };
type Lead = {
  id: string; school_name: string; town: string; contact_name: string | null; status: string;
  admin_note: string | null; created_at: string;
};

/**
 * Member (affiliate) page on the platform domain. Signed out: sign-in form. Signed in: own code,
 * earnings, referred schools and school leads. Everything is read with the member's own session;
 * RLS returns only their own rows.
 */
export default async function MemberPage({ searchParams }: { searchParams: Search }) {
  if ((await getTenant()).kind !== "root") notFound();
  const sp = await searchParams;
  const locale = memberLocale(sp.lang);
  const t = getDictionary(locale);
  const user = await currentUser();

  return (
    <div lang={locale} className="flex min-h-dvh flex-col">
      <div className="hero-glow relative">
        <SiteHeader t={t} rootDomain={rootDomain()} />
        <main className="mx-auto flex w-full max-w-[60rem] flex-col items-center gap-6 px-4 pt-[96px] pb-12 sm:px-8 lg:pt-[124px] lg:pb-16">
          {user ? await Portal({ t, locale, sp, user }) : <SignIn t={t} locale={locale} error={SIGN_IN_ERRORS.find((e) => e === sp.error)} />}
        </main>
      </div>
      <SiteFooter t={t} />
    </div>
  );
}

function SignIn({ t, locale, error }: { t: Dictionary; locale: string; error?: (typeof SIGN_IN_ERRORS)[number] }) {
  const s = t.member.signIn;
  return (
    <section className={`${card} max-w-[500px]`}>
      <LangSwitch path="/member" locale={locale === "so" ? "so" : "en"} />
      <h1 className="hero-title font-display text-[32px] leading-[1.1] font-black text-slate-900">{s.title}</h1>
      <p className="text-slate-700">{s.intro}</p>
      {error && <Alert kind="error" text={s.errors[error]} />}
      <form action="/login/submit" method="post" className="flex flex-col gap-4">
        <label className={label}>{s.email}
          <input name="email" type="email" required maxLength={320} autoComplete="email" className={input} />
        </label>
        <label className={label}>{s.password}
          <input name="password" type="password" required maxLength={200} autoComplete="current-password" className={input} />
        </label>
        <button type="submit" className={button}>{s.submit}</button>
      </form>
      <p className="text-slate-700">
        {s.notMember} <Link href={locale === "so" ? "/become-member?lang=so" : "/become-member"} className="font-bold text-primary underline">{t.member.nav}</Link>
      </p>
    </section>
  );
}

async function Portal({ t, locale, sp, user }: {
  t: Dictionary;
  locale: "en" | "so";
  sp: Awaited<Search>;
  user: NonNullable<Awaited<ReturnType<typeof currentUser>>>;
}) {
  const p = t.member.portal;
  const { supabase } = user;
  const { data: me } = await supabase.from("affiliates")
    .select("full_name, referral_code, commission_rate, status").eq("user_id", user.userId).maybeSingle<Affiliate>();

  const signOut = (
    <form action="/logout" method="post">
      <button type="submit" className="text-sm font-bold text-primary underline">{p.signOut}</button>
    </form>
  );
  if (!me) {
    return (
      <section className={`${card} max-w-[500px]`}>
        <h1 className="font-display text-2xl font-black text-slate-900">{p.notMember}</h1>
        {signOut}
      </section>
    );
  }

  const [{ data: totals }, { data: schools }, { data: leads }] = await Promise.all([
    supabase.rpc("my_affiliate_totals"),
    supabase.rpc("my_referred_schools"),
    supabase.from("affiliate_school_leads")
      .select("id, school_name, town, contact_name, status, admin_note, created_at")
      .order("created_at", { ascending: false }).limit(200),
  ]);
  const money = (totals ?? []) as { currency: string; owed_minor: number; paid_minor: number }[];
  const referred = (schools ?? []) as { school_name: string; referred_on: string; ended_on: string | null }[];
  const rows = (leads ?? []) as Lead[];
  const error = LEAD_ERRORS.find((e) => e === sp.error);
  const active = me.status === "active";
  const opt = <span className="font-normal text-slate-500">({t.member.apply.optional})</span>;
  const status = (s: string) => (isLeadStatus(s) ? p.leadStatus[s] : s);

  return (
    <>
      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-bold text-slate-600">{p.title}</p>
          <div className="flex items-center gap-4">
            <LangSwitch path="/member" locale={locale} />
            {signOut}
          </div>
        </div>
        <h1 className="hero-title font-display text-[30px] leading-[1.1] font-black text-slate-900">{p.hello.replace("{name}", me.full_name)}</h1>
        {!active && <Alert kind="error" text={p.paused} />}
        <div className="flex flex-col gap-2 rounded-2xl bg-primary-tint p-5">
          <p className="text-sm font-bold text-slate-700">{p.code}</p>
          <p className="font-mono text-3xl font-black tracking-[0.2em] text-primary">{me.referral_code}</p>
          <p className="text-sm text-slate-700">{p.codeHint}</p>
        </div>
        <p className="text-slate-700">{p.rate.replace("{rate}", formatRate(me.commission_rate))}</p>
      </section>

      <section className={card} aria-labelledby="earnings">
        <h2 id="earnings" className="font-display text-xl font-black text-slate-900">{p.earnings}</h2>
        {money.length === 0 ? <p className="text-slate-700">{p.noEarnings}</p> : (
          <div className="overflow-x-auto">
            <table>
              <thead><tr><th>{p.currency}</th><th className="text-right">{p.owed}</th><th className="text-right">{p.paid}</th></tr></thead>
              <tbody>
                {money.map((m) => (
                  <tr key={m.currency}>
                    <td>{m.currency}</td>
                    <td className="text-right">{formatMinor(m.owed_minor, m.currency)}</td>
                    <td className="text-right">{formatMinor(m.paid_minor, m.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <h2 className="font-display text-xl font-black text-slate-900">{p.schools}</h2>
        {referred.length === 0 ? <p className="text-slate-700">{p.schoolsEmpty}</p> : (
          <ul className="flex flex-col gap-2">
            {referred.map((s) => (
              <li key={`${s.school_name}-${s.referred_on}`} className="flex flex-wrap justify-between gap-2 border-b border-slate-200 pb-2">
                <span className="font-bold">{s.school_name}</span>
                <span className="text-sm text-slate-600">{p.since} {s.referred_on}{s.ended_on ? ` · ${p.endedOn} ${s.ended_on}` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="leads" className={card} aria-labelledby="leads-title">
        <h2 id="leads-title" className="font-display text-xl font-black text-slate-900">{p.leads}</h2>
        <p className="text-slate-700">{p.leadsIntro}</p>
        {sp.done === "added" && <Alert kind="done" text={p.done.added} />}
        {error && <Alert kind="error" text={p.errors[error]} />}
        {rows.length === 0 ? <p className="text-slate-700">{p.leadsEmpty}</p> : (
          <div className="overflow-x-auto">
            <table>
              <thead><tr><th>{p.schoolName}</th><th>{p.town}</th><th>{p.status}</th><th>{p.registered}</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <span className="font-bold">{r.school_name}</span>
                      {r.admin_note && <span className="block text-sm text-slate-600">{r.admin_note}</span>}
                    </td>
                    <td>{r.town}</td>
                    <td>{status(r.status)}</td>
                    <td className="whitespace-nowrap">{r.created_at.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {active && (
          <form action={addSchoolLead} className="flex flex-col gap-4 border-t border-slate-200 pt-5">
            <h3 className="font-display text-lg font-black text-slate-900">{p.addTitle}</h3>
            <input type="hidden" name="locale" value={locale} />
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={label}>{p.schoolName}
                <input name="school_name" required minLength={2} maxLength={200} className={input} />
              </label>
              <label className={label}>{p.town}
                <input name="town" required minLength={2} maxLength={120} className={input} />
              </label>
              <label className={label}><span>{p.contactName} {opt}</span>
                <input name="contact_name" maxLength={200} className={input} />
              </label>
              <label className={label}><span>{p.contactRole} {opt}</span>
                <input name="contact_role" maxLength={80} placeholder={p.contactRoleHint} className={input} />
              </label>
              <label className={label}><span>{p.contactPhone} {opt}</span>
                <input name="contact_phone" type="tel" maxLength={20} pattern="\+?[0-9 ]{6,20}" className={input} />
              </label>
              <label className={label}><span>{p.contactEmail} {opt}</span>
                <input name="contact_email" type="email" maxLength={320} className={input} />
              </label>
              <label className={label}><span>{p.studentCount} {opt}</span>
                <input name="student_count" type="number" min={1} max={20000} className={input} />
              </label>
            </div>
            <label className={label}><span>{p.note} {opt}</span>
              <textarea name="note" maxLength={1000} rows={3}
                className="rounded-2xl border-2 border-slate-300 bg-paper p-4 text-base text-slate-900 focus:border-primary focus:bg-white" />
            </label>
            <button type="submit" className={`${button} self-start`}>{p.add}</button>
          </form>
        )}
      </section>
    </>
  );
}
