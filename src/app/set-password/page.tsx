import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { currentUser } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { getTenant } from "@/lib/tenant-server";
import { setPassword } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";
import { FIELD, PILL_PRIMARY } from "@/components/Teaching";

const ERRORS = ["short", "mismatch", "failed"] as const;

export default async function SetPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const tenant = await getTenant();
  if (tenant.kind === "unknown") notFound();
  if (!(await currentUser())) redirect(tenant.kind === "root" ? "/member" : "/login");
  const t = getDictionary(tenantLocale(tenant));
  const raw = (await searchParams).error;
  const error = ERRORS.find((e) => e === raw);

  return (
    <main className="mx-auto flex min-h-dvh max-w-[460px] flex-col justify-center px-4 py-10">
      <div className="flex w-full flex-col gap-5 rounded-[28px] bg-white p-6 shadow-[0_1px_3px_rgb(0_0_0/0.06)] sm:p-9">
      <h1 className="hero-title font-display text-[28px] leading-[1.15] font-black text-slate-900">{t.setPassword.title}</h1>
      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm font-semibold text-red-800">{t.setPassword.errors[error]}</p>
      )}
      <form action={setPassword} className="flex flex-col gap-5">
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
      </form>
      </div>
    </main>
  );
}
