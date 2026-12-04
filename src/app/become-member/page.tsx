import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/marketing/SiteHeader";
import { SiteFooter } from "@/components/marketing/SiteFooter";
import { Alert, LangSwitch, button, card, input, label, memberLocale } from "@/components/member/shared";
import { getDictionary } from "@/i18n";
import { rootDomain } from "@/lib/env";
import { getTenant } from "@/lib/tenant-server";
import { applyAsMember } from "./actions";

const ERRORS = ["invalid_input", "too_many", "failed"] as const;
const RATE = "20%";

/** Public page on the platform domain: apply to become an affiliate (member). */
export default async function BecomeMemberPage({ searchParams }: {
  searchParams: Promise<{ lang?: string; error?: string; done?: string }>;
}) {
  if ((await getTenant()).kind !== "root") notFound();
  const sp = await searchParams;
  const locale = memberLocale(sp.lang);
  const t = getDictionary(locale);
  const a = t.member.apply;
  const error = ERRORS.find((e) => e === sp.error);
  const done = sp.done === "1";
  const opt = <span className="font-normal text-slate-500">({a.optional})</span>;
  const q = locale === "so" ? "?lang=so" : "";

  return (
    <div lang={locale} className="flex min-h-dvh flex-col">
      <div className="hero-glow relative">
        <SiteHeader t={t} rootDomain={rootDomain()} />
        <main className="mx-auto grid w-full max-w-[75rem] gap-8 px-5 pt-[96px] pb-12 sm:px-8 lg:grid-cols-2 lg:pt-[124px] lg:pb-20 xl:px-0">
          <section className="flex flex-col gap-5 text-white">
            <h1 className="hero-title font-display text-[36px] leading-[1.1] font-black lg:text-[48px]">{a.title}</h1>
            <p className="text-lg text-hero-fg">{a.intro.replace("{rate}", RATE)}</p>
            <ul className="flex flex-col gap-3 text-base text-hero-fg">
              {[a.point1, a.point2, a.point3.replace("{rate}", RATE)].map((p) => (
                <li key={p} className="flex gap-3"><span aria-hidden="true" className="font-black text-gold">✓</span>{p}</li>
              ))}
            </ul>
            <p className="text-base text-hero-fg">
              {a.haveAccount} <Link href={`/member${q}`} className="font-bold text-white underline">{t.member.login}</Link>
            </p>
          </section>

          <section className={card}>
            <LangSwitch path="/become-member" locale={locale} />
            {done ? (
              <div className="flex flex-col gap-3">
                <h2 className="font-display text-2xl font-black text-slate-900">{a.doneTitle}</h2>
                <p className="text-slate-700">{a.doneBody}</p>
              </div>
            ) : (
              <>
                <h2 className="font-display text-2xl font-black text-slate-900">{a.formTitle}</h2>
                {error && <Alert kind="error" text={a.errors[error]} />}
                <form action={applyAsMember} className="flex flex-col gap-4">
                  <input type="hidden" name="locale" value={locale} />
                  {/* Bot trap: hidden from people and from screen readers. */}
                  <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                    <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
                  </div>
                  <label className={label}>{a.fullName}
                    <input name="full_name" required minLength={2} maxLength={200} autoComplete="name" className={input} />
                  </label>
                  <label className={label}>{a.email}
                    <input name="email" type="email" required maxLength={320} autoComplete="email" className={input} />
                  </label>
                  <label className={label}><span>{a.phone} {opt}</span>
                    <input name="phone" type="tel" maxLength={20} pattern="\+?[0-9 ]{6,20}" autoComplete="tel" className={input} />
                  </label>
                  <label className={label}><span>{a.region} {opt}</span>
                    <input name="region" maxLength={120} placeholder={a.regionHint} className={input} />
                  </label>
                  <label className={label}><span>{a.pitch} {opt}</span>
                    <textarea name="pitch" maxLength={1000} rows={3} placeholder={a.pitchHint}
                      className="rounded-2xl border-2 border-slate-300 bg-paper p-4 text-base text-slate-900 focus:border-primary focus:bg-white" />
                  </label>
                  <label className="flex items-start gap-3 text-[15px] text-slate-800">
                    <input name="terms" type="checkbox" value="yes" required className="mt-1 size-5" />
                    <span>{a.terms}. <Link href={`/affiliate-terms${q}`} className="font-bold text-primary underline">{a.termsLink}</Link></span>
                  </label>
                  <button type="submit" className={button}>{a.submit}</button>
                </form>
              </>
            )}
          </section>
        </main>
      </div>
      <SiteFooter t={t} />
    </div>
  );
}
