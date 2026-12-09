import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { currentUser } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { getTenant } from "@/lib/tenant-server";
import { verifyMfa } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";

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
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">{enroll ? t.mfa.enrollTitle : t.mfa.verifyTitle}</h1>
      {enroll && (
        <div className="flex flex-col items-center gap-3">
          <p className="text-sm text-slate-700">{t.mfa.enrollHelp}</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL from Supabase */}
          <img src={enroll.qr} alt={t.mfa.qrAlt} width={180} height={180} />
          <p className="text-sm text-slate-700">
            {t.mfa.secretLabel} <code data-testid="totp-secret" className="break-all font-mono">{enroll.secret}</code>
          </p>
        </div>
      )}
      {tooMany && (
        <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{t.mfa.tooMany}</p>
      )}
      {hasError && (
        <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{t.mfa.wrongCode}</p>
      )}
      <form action={verifyMfa} className="flex flex-col gap-4">
        <input type="hidden" name="factorId" value={factorId} />
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t.mfa.code}
          <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required
            className="rounded border border-slate-400 p-2 text-base tracking-widest" />
        </label>
        <SubmitButton className="rounded bg-primary p-2 font-medium text-white">{t.mfa.submit}</SubmitButton>
      </form>
    </main>
  );
}
