import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { tenantLocale } from "@/lib/tenant";
import { getTenant } from "@/lib/tenant-server";
import { SubmitButton } from "@/components/SubmitButton";
import { PILL_PRIMARY } from "@/components/Teaching";

const TOKEN = /^[A-Za-z0-9_-]{10,200}$/;
const TYPES = ["invite", "recovery", "email"];

/** R21: the email link lands here; the token is only used when the person presses Continue. */
export default async function ContinuePage({ searchParams }: { searchParams: Promise<{ token_hash?: string; type?: string }> }) {
  const tenant = await getTenant();
  // Root: affiliate invitations (member page). Schools and the admin host as before.
  if (tenant.kind === "unknown") notFound();
  const t = getDictionary(tenantLocale(tenant));
  const { token_hash = "", type = "" } = await searchParams;
  if (!TOKEN.test(token_hash) || !TYPES.includes(type)) redirect(tenant.kind === "root" ? "/member?error=invalid" : "/login?error=invalid");
  const title = tenant.kind === "school" ? tenant.name : tenant.kind === "root" ? t.app.title : t.login.platformAdmin;

  return (
    <main className="mx-auto flex min-h-dvh max-w-[460px] flex-col justify-center gap-6 px-4 py-10">
      <div className="flex flex-col gap-1">
        <p className="font-display text-lg font-black text-slate-900">{title}</p>
        <h1 className="hero-title font-display text-[28px] leading-[1.15] font-black text-slate-900">{t.authContinue.title}</h1>
      </div>
      <form action="/auth/confirm" method="post" className="flex w-full flex-col gap-5 rounded-[28px] bg-white p-6 shadow-[0_1px_3px_rgb(0_0_0/0.06)] sm:p-9">
        <p className="text-base leading-[1.55] text-slate-700">{type === "recovery" ? t.authContinue.introReset : t.authContinue.intro}</p>
        <input type="hidden" name="token_hash" value={token_hash} />
        <input type="hidden" name="type" value={type} />
        <SubmitButton className={`${PILL_PRIMARY} w-full text-[17px] hover:bg-primary-dark`}>{t.authContinue.button}</SubmitButton>
      </form>
    </main>
  );
}
