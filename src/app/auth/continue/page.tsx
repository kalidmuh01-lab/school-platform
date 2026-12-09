import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { tenantLocale } from "@/lib/tenant";
import { getTenant } from "@/lib/tenant-server";
import { SubmitButton } from "@/components/SubmitButton";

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
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-6 py-10 sm:px-10">
      <div className="flex flex-col gap-1">
        <p className="font-medium text-slate-600">{title}</p>
        <h1 className="hero-title text-3xl font-semibold">{t.authContinue.title}</h1>
      </div>
      <form action="/auth/confirm" method="post" className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-5 sm:p-6">
        <p className="text-slate-700">{type === "recovery" ? t.authContinue.introReset : t.authContinue.intro}</p>
        <input type="hidden" name="token_hash" value={token_hash} />
        <input type="hidden" name="type" value={type} />
        <SubmitButton className="rounded bg-primary p-2.5 font-medium text-white hover:bg-primary-dark">{t.authContinue.button}</SubmitButton>
      </form>
    </main>
  );
}
