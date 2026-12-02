import Link from "next/link";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";

// Sign out and the main menu are in the shared menu (AppNav) on every page.
export default async function DashboardPage() {
  const { tenant, roles } = await requireAccess();
  const t = getDictionary(tenantLocale(tenant));
  const title = tenant.kind === "school" ? tenant.name : t.login.platformAdmin;
  const isAdmin = roles.includes("school_admin");
  const onlyParent = roles.length === 1 && roles[0] === "parent";
  const tile = "rounded border border-slate-300 p-4 text-lg font-medium hover:bg-slate-50";

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-4 p-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {tenant.kind !== "school" && (
          <form action="/logout" method="post">
            <button type="submit" className="rounded border border-slate-400 px-3 py-1 text-sm">{t.dashboard.signOut}</button>
          </form>
        )}
      </header>
      {tenant.kind === "school" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Link href="/students" className={tile}><span aria-hidden>→ </span>{t.nav.students}</Link>
          {!onlyParent && <Link href="/classes" className={tile}><span aria-hidden>→ </span>{t.nav.classes}</Link>}
          {isAdmin && <Link href="/year-end" className={tile}><span aria-hidden>→ </span>{t.nav.yearEnd}</Link>}
          {isAdmin && <Link href="/settings" className={tile}><span aria-hidden>→ </span>{t.nav.settings}</Link>}
          {isAdmin && <Link href="/export" className={tile}><span aria-hidden>→ </span>{t.nav.dataExport}</Link>}
        </div>
      )}
      <p data-testid="roles">
        {t.dashboard.yourRoles}{" "}
        {roles.length ? roles.map((r) => t.roles[r]).join(", ") : t.roles.super_admin}
      </p>
    </main>
  );
}
