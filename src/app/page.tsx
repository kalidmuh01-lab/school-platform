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
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center gap-6 px-6 py-10 sm:px-12">
      <h1 className="hero-title text-4xl font-semibold sm:text-5xl">{title}</h1>
      {tenant.kind === "root" ? (
        <p className="text-lg text-slate-600">{t.app.tagline}</p>
      ) : (
        <Link href="/login" className="self-start rounded bg-primary px-5 py-2.5 font-medium text-white hover:bg-primary-dark">{t.login.submit}</Link>
      )}
    </main>
  );
}
