import Link from "next/link";
import { BrandMark, Icon, type IconName } from "@/components/Icon";
import type { Dictionary } from "@/i18n";

const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

/** The school's initial on petrol: a stand-in for the logo on public pages (no extra reads). */
function SchoolBadge({ name, className }: { name: string; className: string }) {
  const initial = Array.from(name.trim())[0]?.toUpperCase() ?? "";
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-xl bg-primary font-display font-black text-white ${className}`}>
      {initial}
    </span>
  );
}

/** One dotless i with the sand dot of the Darilmi wordmark. */
function DotI() {
  return (
    <span className="relative inline-block">
      ı<span className="absolute top-[0.07em] left-1/2 -ml-[0.095em] size-[0.19em] rounded-full bg-amber-300" />
    </span>
  );
}

/** The darilmi wordmark (visual only: callers give the name to screen readers). Size comes from the parent. */
function Wordmark() {
  return (
    <span aria-hidden className="font-display leading-none font-extrabold tracking-tight text-slate-900">
      dar<DotI />lm<DotI />
    </span>
  );
}

/** "Powered by" + the darilmi mark and wordmark. */
function PoweredBy({ label }: { label: string }) {
  return (
    <p className="flex items-center justify-center gap-2 text-sm text-slate-600 lg:justify-start">
      {label}
      <span className="flex items-center gap-1.5">
        <BrandMark className="size-5" />
        <span className="text-base"><Wordmark /></span>
        <span className="sr-only">Darilmi</span>
      </span>
    </p>
  );
}

function RoleCard({ href, label, hint, icon }: { href: string; label: string; hint: string; icon: IconName }) {
  return (
    <li>
      <Link href={href}
        className="group flex min-h-16 items-center gap-4 rounded-3xl bg-white px-5 py-4 shadow-[0_1px_2px_rgb(34_48_47/0.06)] ring-primary hover:ring-2 sm:min-h-20">
        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary-tint text-primary-dark">
          <Icon name={icon} className="size-6" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-display text-lg leading-snug font-extrabold text-slate-900">{label}</span>
          <span className="text-sm text-slate-600">{hint}</span>
        </span>
        <span aria-hidden className="text-2xl text-primary transition-transform group-hover:translate-x-0.5">→</span>
      </Link>
    </li>
  );
}

/**
 * Start page on a school's domain (and on the super admin domain). Shows only the name the host
 * already resolved: no database reads on this public page. Each role card opens the sign-in page.
 */
export function SchoolWelcome({ t, title, admin = false }: { t: Dictionary; title: string; admin?: boolean }) {
  const w = t.welcome;
  const badge = admin ? <BrandMark className="size-12" /> : <SchoolBadge name={title} className="size-12 text-2xl" />;
  return (
    <main className="grid min-h-dvh grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Brand side (from lg): the school's badge and a warm welcome. Decorative: the same words are in the main column. */}
      <section aria-hidden className="relative hidden overflow-hidden bg-primary-tint lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="flex items-center gap-3">
          {badge}
          <span className="font-display text-2xl font-black text-slate-900">{admin ? <Wordmark /> : title}</span>
        </div>
        <div className="relative z-10 flex max-w-md flex-col gap-4">
          <p className="font-display text-5xl leading-tight font-black text-primary-dark">{t.login.welcome}</p>
          <p className="text-lg text-slate-700">{t.login.tagline}</p>
        </div>
        <span className="h-6" />
        <span className="absolute -right-24 -bottom-24 size-96 rounded-full bg-amber-300/60" />
        <span className="absolute -right-6 bottom-32 size-40 rounded-full bg-primary/15" />
        <span className="absolute right-40 -bottom-10 size-28 rounded-full bg-green-300/60" />
      </section>

      <div className="flex flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto flex w-full max-w-lg flex-col gap-8">
          <div className="flex items-center gap-3 lg:hidden">
            {admin ? <BrandMark className="size-11" /> : <SchoolBadge name={title} className="size-11 text-xl" />}
            {admin ? <span className="text-2xl"><Wordmark /><span className="sr-only">Darilmi</span></span>
              : <span className="font-display text-xl font-black text-slate-900">{title}</span>}
          </div>

          <div className="flex flex-col gap-2">
            <h1 className="hero-title font-display text-4xl font-black sm:text-5xl">
              {admin ? title : fill(w.title, { school: title })}
            </h1>
            <p className="text-lg text-slate-700">{admin ? w.adminIntro : w.intro}</p>
          </div>

          {admin ? (
            <Link href="/login" className="bg-primary inline-flex min-h-14 items-center justify-center text-lg font-bold text-white sm:self-start sm:px-10">
              {t.login.submit}
            </Link>
          ) : (
            <section aria-labelledby="who-h" className="flex flex-col gap-3">
              <p id="who-h" className="text-sm font-bold tracking-wide text-slate-600 uppercase">{w.whoAreYou}</p>
              <ul className="flex flex-col gap-3">
                <RoleCard href="/login?as=parent" label={w.parent} hint={w.parentHint} icon="students" />
                <RoleCard href="/login?as=teacher" label={w.teacher} hint={w.teacherHint} icon="classes" />
                <RoleCard href="/login?as=staff" label={w.staff} hint={w.staffHint} icon="school" />
              </ul>
            </section>
          )}

          <PoweredBy label={w.poweredBy} />
        </div>
      </div>
    </main>
  );
}
