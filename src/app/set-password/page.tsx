import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { hasFreshEmailLinkProof } from "@/lib/password-proof";
import { currentUser } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { getTenant } from "@/lib/tenant-server";
import { setPassword } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";
import { FIELD, PILL_PRIMARY } from "@/components/Teaching";

const ERRORS = ["short", "mismatch", "failed", "expired"] as const;

export default async function SetPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const tenant = await getTenant();
  if (tenant.kind === "unknown") notFound();
  const user = await currentUser();
  if (!user) redirect(tenant.kind === "root" ? "/member" : "/login");
  // Review 2026-12-09, finding 4: the form is only for a fresh invitation or reset link.
  const { data: auth } = await user.supabase.auth.getClaims();
  const fresh = hasFreshEmailLinkProof(auth?.claims?.amr);
  const t = getDictionary(tenantLocale(tenant));
  const raw = (await searchParams).error;
  const error = fresh ? ERRORS.find((e) => e === raw) : "expired";

  return (
    <main className="mx-auto flex min-h-dvh max-w-[460px] flex-col justify-center px-4 py-10">
      <div className="flex w-full flex-col gap-5 rounded-[28px] bg-white p-6 shadow-[0_1px_3px_rgb(0_0_0/0.06)] sm:p-9">
      <h1 className="hero-title font-display text-[28px] leading-[1.15] font-black text-slate-900">{t.setPassword.title}</h1>
      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm font-semibold text-red-800">{t.setPassword.errors[error]}</p>
      )}
      {!fresh && tenant.kind !== "root" && (
        <a href="/login/forgot" className="inline-flex min-h-11 items-center self-start text-[15px] font-bold text-primary underline">{t.setPassword.newLink}</a>
      )}
      {fresh && <form action={setPassword} className="flex flex-col gap-5">
        <label className="flex flex-col gap-2 text-[15px] font-bold text-slate-900">
          {t.setPassword.password}
          <input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={200} required
            className={`${FIELD} min-h-12`} />
        </label>
        <label className="flex flex-col gap-2 text-[15px] font-bold text-slate-900">
          {t.setPassword.confirm}
          <input name="confirm" type="password" autoComplete="new-password" minLength={10} maxLength={200} required
            className={`${FIELD} min-h-12`} />
        </label>
        <SubmitButton className={`${PILL_PRIMARY} w-full text-[17px] hover:bg-primary-dark`}>{t.setPassword.submit}</SubmitButton>
      </form>}
      </div>
    </main>
  );
}
