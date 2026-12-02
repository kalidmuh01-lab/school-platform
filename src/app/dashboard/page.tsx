import Link from "next/link";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";

export default async function DashboardPage() {
  const { tenant, roles } = await requireAccess();
  const t = getDictionary(tenantLocale(tenant));
  const title = tenant.kind === "school" ? tenant.name : t.login.platformAdmin;

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-4 p-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <form action="/logout" method="post">
          <button type="submit" className="rounded border border-slate-400 px-3 py-1 text-sm">{t.dashboard.signOut}</button>
        </form>
      </header>
      {tenant.kind === "school" && (
        <nav className="flex gap-4">
          <Link href="/students" className="underline">{t.nav.students}</Link>
          {!(roles.length === 1 && roles[0] === "parent") && <Link href="/classes" className="underline">{t.nav.classes}</Link>}
          {roles.includes("school_admin") && <Link href="/members" className="underline">{t.nav.members}</Link>}
          {roles.includes("school_admin") && <Link href="/settings" className="underline">{t.nav.settings}</Link>}
        </nav>
      )}
      <p data-testid="roles">
        {t.dashboard.yourRoles}{" "}
        {roles.length ? roles.map((r) => t.roles[r]).join(", ") : t.roles.super_admin}
      </p>
    </main>
  );
}
