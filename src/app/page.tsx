import Link from "next/link";
import { notFound } from "next/navigation";
import { BrandMark } from "@/components/Icon";
import { getDictionary } from "@/i18n";
import { tenantLocale } from "@/lib/tenant";
import { getTenant } from "@/lib/tenant-server";

export default async function HomePage() {
  const tenant = await getTenant();
  if (tenant.kind === "unknown") notFound();
  const t = getDictionary(tenantLocale(tenant));
  const title = tenant.kind === "school" ? tenant.name : tenant.kind === "admin" ? t.login.platformAdmin : t.app.title;

  return (
    <main className="relative flex min-h-dvh flex-col justify-center overflow-hidden bg-primary-tint px-6 py-12 sm:px-12">
      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-col gap-6">
        <BrandMark className="size-16" />
        <p className="font-display text-2xl font-black text-primary-dark">{t.login.welcome}</p>
        <h1 className="hero-title font-display text-4xl font-black sm:text-6xl">{title}</h1>
        {tenant.kind === "root" ? (
          <p className="text-lg text-slate-700">{t.app.tagline}</p>
        ) : (
          <>
            <p className="max-w-xl text-lg text-slate-700">{t.login.tagline}</p>
            <Link href="/login" className="bg-primary inline-flex min-h-12 items-center self-start text-base font-bold text-white">{t.login.submit}</Link>
          </>
        )}
      </div>
      <span aria-hidden className="absolute -right-32 -bottom-32 size-[28rem] rounded-full bg-amber-300/60" />
      <span aria-hidden className="absolute right-24 bottom-40 size-40 rounded-full bg-primary/15" />
      <span aria-hidden className="absolute right-72 -bottom-12 size-32 rounded-full bg-green-300/60" />
    </main>
  );
}
