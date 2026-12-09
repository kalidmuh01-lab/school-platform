import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { hasFreshEmailLinkProof } from "@/lib/password-proof";
import { currentUser } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { getTenant } from "@/lib/tenant-server";
import { setPassword } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";

const ERRORS = ["short", "mismatch", "failed", "expired"] as const;

export default async function SetPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const tenant = await getTenant();
  if (tenant.kind === "unknown") notFound();
  const user = await currentUser();
  if (!user) redirect(tenant.kind === "root" ? "/member" : "/login");
  // Review 2026-12-09, finding 4: the form is only for a fresh invitation or reset link.
  const { data: auth } = await user.supabase.auth.getClaims();
  const fresh = hasFreshEmailLinkProof(auth?.claims?.amr, Math.floor(Date.now() / 1000));
  const t = getDictionary(tenantLocale(tenant));
  const raw = (await searchParams).error;
  const error = fresh ? ERRORS.find((e) => e === raw) : "expired";

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">{t.setPassword.title}</h1>
      {error && (
        <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{t.setPassword.errors[error]}</p>
      )}
      {!fresh && tenant.kind !== "root" && (
        <a href="/login/forgot" className="text-sm font-medium text-primary underline">{t.setPassword.newLink}</a>
      )}
      {fresh && <form action={setPassword} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t.setPassword.password}
          <input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={200} required
            className="rounded border border-slate-400 p-2 text-base" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t.setPassword.confirm}
          <input name="confirm" type="password" autoComplete="new-password" minLength={10} maxLength={200} required
            className="rounded border border-slate-400 p-2 text-base" />
        </label>
        <SubmitButton className="rounded bg-primary p-2 font-medium text-white">{t.setPassword.submit}</SubmitButton>
      </form>}
    </main>
  );
}
