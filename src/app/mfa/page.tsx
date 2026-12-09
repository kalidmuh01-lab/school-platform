import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { currentUser } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { getTenant } from "@/lib/tenant-server";
import { verifyMfa } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";
import { FIELD, PILL_PRIMARY } from "@/components/Teaching";

export default async function MfaPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const tenant = await getTenant();
  if (tenant.kind === "root" || tenant.kind === "unknown") notFound();
  const t = getDictionary(tenantLocale(tenant));
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.aal === "aal2") redirect("/dashboard");
  const { supabase } = user;
  const errorKey = (await searchParams).error;
  const hasError = errorKey === "code";
  const tooMany = errorKey === "too_many";

  const factors = await supabase.auth.mfa.listFactors();
  const verified = (factors.data?.totp ?? []).find((f) => f.status === "verified");

  let factorId = verified?.id;
  let enroll: { qr: string; secret: string } | null = null;
  if (!verified) {
    // Start a fresh enrollment; drop half-finished ones first.
    for (const f of factors.data?.all ?? []) {
      if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp" });
    if (error || !data) redirect("/logout?reason=signed_out");
    factorId = data.id;
    enroll = { qr: data.totp.qr_code, secret: data.totp.secret };
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-[460px] flex-col justify-center px-4 py-10">
      <div className="flex w-full flex-col gap-5 rounded-[28px] bg-white p-6 shadow-[0_1px_3px_rgb(0_0_0/0.06)] sm:p-9">
      <h1 className="hero-title font-display text-[28px] leading-[1.15] font-black text-slate-900">{enroll ? t.mfa.enrollTitle : t.mfa.verifyTitle}</h1>
      {enroll && (
        <div className="flex flex-col items-center gap-3">
          <p className="text-base leading-[1.55] text-slate-700">{t.mfa.enrollHelp}</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL from Supabase */}
          <img src={enroll.qr} alt={t.mfa.qrAlt} width={180} height={180} />
          <p className="text-sm text-slate-700">
            {t.mfa.secretLabel} <code data-testid="totp-secret" className="break-all font-mono">{enroll.secret}</code>
          </p>
        </div>
      )}
      {tooMany && (
        <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm font-semibold text-red-800">{t.mfa.tooMany}</p>
      )}
      {hasError && (
        <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm font-semibold text-red-800">{t.mfa.wrongCode}</p>
      )}
      <form action={verifyMfa} className="flex flex-col gap-5">
        <input type="hidden" name="factorId" value={factorId} />
        <label className="flex flex-col gap-2 text-[15px] font-bold text-slate-900">
          {t.mfa.code}
          <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required
            className={`${FIELD} min-h-12 tracking-widest`} />
        </label>
        <SubmitButton className={`${PILL_PRIMARY} w-full text-[17px] hover:bg-primary-dark`}>{t.mfa.submit}</SubmitButton>
      </form>
      </div>
    </main>
  );
}
