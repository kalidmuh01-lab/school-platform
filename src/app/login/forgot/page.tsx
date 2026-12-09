import { notFound } from "next/navigation";
import { BrandMark } from "@/components/Icon";
import { PoweredBy } from "@/components/marketing/Brand";
import { getDictionary } from "@/i18n";
import { tenantLocale } from "@/lib/tenant";
import { getTenant } from "@/lib/tenant-server";
import { requestPasswordReset } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";

/** "Forgot password?" for a school (or the admin console). Not on the platform domain. */
export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const tenant = await getTenant();
  if (tenant.kind !== "school" && tenant.kind !== "admin") notFound();
  const t = getDictionary(tenantLocale(tenant));
  const l = t.login;
  const sent = (await searchParams).sent === "1";
  const title = tenant.kind === "school" ? tenant.name : l.platformAdmin;
  const initial = Array.from(title.trim())[0]?.toUpperCase() ?? "";

  return (
    <main className="flex min-h-dvh flex-col items-center px-4 pt-14 pb-10 sm:justify-center">
      <div className="flex w-full max-w-[460px] flex-col gap-5 rounded-[28px] bg-white p-6 shadow-[0_1px_3px_rgb(0_0_0/0.06)] sm:p-9">
        <div className="flex items-center gap-3">
          {tenant.kind === "school" ? (
            <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-(--color-primary) font-display text-xl font-black text-white">{initial}</span>
          ) : (
            <BrandMark className="size-11 shrink-0" />
          )}
          <p className="font-display text-lg font-black text-slate-900">{title}</p>
        </div>
        <h1 className="hero-title font-display text-[32px] leading-[1.1] font-black text-slate-900">{l.forgotTitle}</h1>
        {sent ? (
          <p role="status" className="rounded-2xl bg-green-50 p-4 text-sm font-semibold text-green-900">{l.forgotSent}</p>
        ) : (
          <>
            <p className="text-base leading-[1.55] text-slate-700">{l.forgotIntro}</p>
            <form action={requestPasswordReset} className="flex flex-col gap-5">
              <label className="flex flex-col gap-2 text-[15px] font-bold text-slate-900">
                {l.email}
                <input name="email" type="email" autoComplete="email" required maxLength={320} className="h-14 rounded-2xl border-2 border-primary bg-paper px-[18px] text-[17px] font-semibold text-slate-900 focus:bg-white" />
              </label>
              <SubmitButton className="min-h-14 rounded-full bg-(--color-primary) text-[17px] font-extrabold text-white hover:bg-primary-dark">
                {l.forgotSubmit}
              </SubmitButton>
            </form>
          </>
        )}
        <a href="/login" className="text-[15px] font-bold text-primary">{l.forgotBack}</a>
      </div>
      <div className="mt-7">
        <PoweredBy label={l.poweredBy} name={t.app.title} />
      </div>
    </main>
  );
}
