import { notFound } from "next/navigation";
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

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-6 py-10 sm:px-10">
      <div className="flex flex-col gap-1">
        <p className="font-medium text-slate-600">{title}</p>
        <h1 className="hero-title text-3xl font-semibold">{t.login.title}</h1>
      </div>
      {error && (
        <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {t.login.errors[error]}
        </p>
      )}
      <form action="/login/submit" method="post" className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-5 shadow-[0_1px_0_var(--color-rule)] sm:p-6">
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t.login.email}
          <input name="email" type="email" autoComplete="email" required maxLength={320}
            className="rounded border border-slate-400 p-2 text-base" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t.login.password}
          <input name="password" type="password" autoComplete="current-password" required maxLength={200}
            className="rounded border border-slate-400 p-2 text-base" />
        </label>
        <button type="submit" className="mt-1 rounded bg-primary p-2.5 font-medium text-white hover:bg-primary-dark">
          {t.login.submit}
        </button>
      </form>
    </main>
  );
}
