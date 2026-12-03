import { notFound } from "next/navigation";
import { BrandMark } from "@/components/Icon";
import { getDictionary } from "@/i18n";
import { tenantLocale } from "@/lib/tenant";
import { getTenant } from "@/lib/tenant-server";

const ERRORS = ["invalid", "no_membership", "school_suspended", "signed_out", "too_many"] as const;
type ErrorKey = (typeof ERRORS)[number];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const tenant = await getTenant();
  if (tenant.kind === "root" || tenant.kind === "unknown") notFound();
  const t = getDictionary(tenantLocale(tenant));
  const raw = (await searchParams).error;
  const error = ERRORS.find((e): e is ErrorKey => e === raw);
  const title = tenant.kind === "school" ? tenant.name : t.login.platformAdmin;

  const l = t.login;
  const field = "rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 text-base font-normal focus:border-primary focus:bg-white";

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Brand side (from lg): warm welcome with the brand mark. Decorative shapes only. */}
      <section aria-hidden className="relative hidden overflow-hidden bg-primary-tint lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="flex items-center gap-3">
          <BrandMark className="size-12" />
          <span className="font-display text-2xl font-black text-slate-900">{title}</span>
        </div>
        <div className="relative z-10 flex max-w-md flex-col gap-4">
          <p className="font-display text-5xl font-black leading-tight text-primary-dark">{l.welcome}</p>
          <p className="text-lg text-slate-700">{l.tagline}</p>
        </div>
        <span className="absolute -right-24 -bottom-24 size-96 rounded-full bg-amber-300/60" />
        <span className="absolute -right-6 bottom-32 size-40 rounded-full bg-primary/15" />
        <span className="absolute right-40 -bottom-10 size-28 rounded-full bg-green-300/60" />
      </section>

      <div className="flex flex-col justify-center gap-6 px-5 py-10 sm:px-10">
        <div className="mx-auto flex w-full max-w-md flex-col gap-6">
          <div className="flex items-center gap-3 lg:hidden">
            <BrandMark className="size-10" />
            <span className="font-display text-xl font-black">{title}</span>
          </div>
          <div className="flex flex-col gap-1">
            <p className="font-semibold text-slate-600"><span className="lg:hidden">{l.welcome} · </span>{title}</p>
            <h1 className="hero-title font-display text-4xl font-black">{l.title}</h1>
          </div>
          {error && (
            <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm font-semibold text-red-800">
              {l.errors[error]}
            </p>
          )}
          <form action="/login/submit" method="post" className="flex flex-col gap-4 rounded-3xl bg-white p-6 shadow-[0_1px_2px_rgb(34_48_47/0.06)] sm:p-8">
            <label className="flex flex-col gap-1.5 text-sm font-bold">
              {l.email}
              <input name="email" type="email" autoComplete="email" required maxLength={320} className={field} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-bold">
              {l.password}
              <input name="password" type="password" autoComplete="current-password" required maxLength={200} className={field} />
            </label>
            <button type="submit" className="bg-primary mt-2 min-h-12 text-base font-bold text-white">
              {l.submit}
            </button>
          </form>
          <section aria-labelledby="help-h" className="flex flex-col gap-2 px-1">
            <h2 id="help-h" className="font-sans text-sm font-semibold text-slate-600">{l.help}</h2>
            <details className="group rounded-2xl bg-white px-4 py-3">
              <summary className="cursor-pointer font-bold text-primary-dark">{l.helpParent}</summary>
              <p className="mt-2 text-sm text-slate-700">{l.helpParentText}</p>
            </details>
            <details className="group rounded-2xl bg-white px-4 py-3">
              <summary className="cursor-pointer font-bold text-primary-dark">{l.helpStaff}</summary>
              <p className="mt-2 text-sm text-slate-700">{l.helpStaffText}</p>
            </details>
          </section>
        </div>
      </div>
    </main>
  );
}
