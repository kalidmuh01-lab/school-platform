import type { Dictionary } from "@/i18n";
import { SiteHeader } from "./SiteHeader";

/**
 * Step 1 of signing in, on the platform domain: type the school's address, go to its own sign-in.
 * `recent` is the school remembered on this device (address only, never a school name).
 */
export function FindSchool({ t, rootDomain, error, recent }: {
  t: Dictionary;
  rootDomain: string;
  error: boolean;
  recent: { address: string; href: string } | null;
}) {
  const f = t.findSchool;
  return (
    <div className="hero-glow relative flex min-h-dvh flex-col">
      <SiteHeader t={t} rootDomain={rootDomain} />
      <main className="flex flex-1 items-start justify-center px-4 pt-[96px] pb-10 lg:items-center lg:pt-[124px] lg:pb-16">
        <div className="flex w-full max-w-[500px] flex-col gap-[22px] rounded-[28px] bg-white p-6 shadow-[0_24px_60px_rgb(0_0_0/0.3)] sm:p-10">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-extrabold tracking-[1.5px] text-primary uppercase">{f.eyebrow}</p>
            <h1 className="hero-title font-display text-[32px] leading-[1.1] font-black text-slate-900">{f.title}</h1>
            <p className="text-base leading-[1.55] text-slate-700">{f.intro}</p>
          </div>
          {error && (
            <p id="find-error" role="alert" className="rounded-2xl bg-red-50 p-4 text-sm font-semibold text-red-800">{f.errorAddress}</p>
          )}
          <form action="/login/find" method="post" className="flex flex-col gap-[22px]">
            <div className="flex flex-col gap-2">
              <label htmlFor="school" className="text-[15px] font-bold text-slate-900">{f.label}</label>
              <div className="flex h-14 items-center rounded-2xl border-2 border-primary bg-paper focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary">
                <input
                  id="school"
                  name="school"
                  type="text"
                  required
                  maxLength={63}
                  autoComplete="off"
                  placeholder={t.marketing.hero.yourSchool}
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-describedby={error ? "school-suffix find-error" : "school-suffix"}
                  aria-invalid={error || undefined}
                  className="h-full min-w-0 flex-1 rounded-2xl border-0 bg-transparent pl-[18px] text-[17px] font-semibold text-slate-900 focus-visible:outline-none"
                />
                <span id="school-suffix" className="shrink-0 pr-[18px] pl-1 text-[17px] font-bold text-slate-600">.{rootDomain}</span>
              </div>
            </div>
            <button type="submit" className="min-h-14 rounded-full bg-(--color-primary) text-[17px] font-extrabold text-white hover:bg-primary-dark">
              {f.submit}
            </button>
          </form>
          {recent && (
            <div className="flex flex-col gap-2.5 border-t border-rule pt-[18px]">
              <p className="text-sm font-bold text-slate-600">{f.recent}</p>
              <a href={recent.href} className="flex items-center justify-between gap-3 rounded-2xl bg-primary-tint px-4 py-3 no-underline hover:ring-2 hover:ring-primary/40">
                <span className="flex min-w-0 items-center gap-3">
                  <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-(--color-primary) font-display text-base font-black text-white">
                    {recent.address.charAt(0).toUpperCase()}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-base font-extrabold text-slate-900">{recent.address}</span>
                    <span className="text-[13px] text-slate-600">{f.recentGo}</span>
                  </span>
                </span>
                <span aria-hidden="true" className="text-xl text-primary">→</span>
              </a>
            </div>
          )}
          <p className="text-sm leading-[1.55] text-slate-600">{f.help}</p>
        </div>
      </main>
    </div>
  );
}
