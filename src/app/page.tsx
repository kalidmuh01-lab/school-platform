import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary } from "@/i18n";
import { tenantLocale } from "@/lib/tenant";
import { getTenant } from "@/lib/tenant-server";

export default async function HomePage() {
  const tenant = await getTenant();
  if (tenant.kind === "unknown") notFound();
  const t = getDictionary(tenantLocale(tenant));
  const title = tenant.kind === "school" ? tenant.name : tenant.kind === "admin" ? t.login.platformAdmin : t.app.title;

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
      {tenant.kind === "root" ? (
        <p className="text-slate-600">{t.app.tagline}</p>
      ) : (
        <Link href="/login" className="rounded bg-slate-900 px-4 py-2 font-medium text-white">{t.login.submit}</Link>
      )}
    </main>
  );
}
