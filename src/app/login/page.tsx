import { notFound } from "next/navigation";
import { getDictionary } from "@/i18n";
import { tenantLocale } from "@/lib/tenant";
import { getTenant } from "@/lib/tenant-server";
import { signIn } from "./actions";

const ERRORS = ["invalid", "no_membership", "school_suspended", "signed_out"] as const;
type ErrorKey = (typeof ERRORS)[number];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const tenant = await getTenant();
  if (tenant.kind === "root" || tenant.kind === "unknown") notFound();
  const t = getDictionary(tenantLocale(tenant));
  const raw = (await searchParams).error;
  const error = ERRORS.find((e): e is ErrorKey => e === raw);
  const title = tenant.kind === "school" ? tenant.name : t.login.platformAdmin;

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <div>
        <p className="text-sm text-slate-600">{title}</p>
        <h1 className="text-2xl font-semibold">{t.login.title}</h1>
      </div>
      {error && (
        <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {t.login.errors[error]}
        </p>
      )}
      <form action={signIn} className="flex flex-col gap-4">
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
        <button type="submit" className="rounded bg-slate-900 p-2 font-medium text-white">
          {t.login.submit}
        </button>
      </form>
    </main>
  );
}
