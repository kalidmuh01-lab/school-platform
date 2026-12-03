import Link from "next/link";
import type { Role } from "@/lib/access";
import { getDictionary } from "@/i18n";
import { createClient } from "@/lib/supabase/server";
import { tenantLocale } from "@/lib/tenant";
import { getTenant } from "@/lib/tenant-server";

/**
 * Shared menu on every page of a school domain, shown only to a signed-in member.
 * Only links; every page still checks access itself (requireAccess + RLS).
 */
export async function AppNav() {
  const tenant = await getTenant();
  if (tenant.kind !== "school") return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return null;
  const { data: rows } = await supabase.from("memberships").select("role")
    .eq("school_id", tenant.schoolId).eq("user_id", userId).eq("status", "active");
  const roles = [...new Set((rows ?? []).map((r) => r.role as Role))];
  if (roles.length === 0) return null;
  const t = getDictionary(tenantLocale(tenant));
  const isAdmin = roles.includes("school_admin");
  const onlyParent = roles.length === 1 && roles[0] === "parent";
  const link = "shrink-0 rounded-md px-3 py-2 text-slate-700 hover:bg-slate-100 hover:text-slate-900";
  const initial = tenant.name.trim().charAt(0).toUpperCase() || "S";

  return (
    <nav aria-label={t.nav.menu} className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur print:hidden">
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-3 py-2 sm:px-6">
        <Link href="/dashboard" className="flex shrink-0 items-center gap-2 rounded-md py-1 pr-2">
          <span aria-hidden className="grid size-8 place-items-center rounded-md bg-slate-900 text-sm font-semibold text-white">{initial}</span>
          <span className="sr-only max-w-48 truncate font-semibold sm:not-sr-only">{tenant.name}</span>
        </Link>
        <div className="-mx-1 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1 text-sm">
          <Link href="/dashboard" className={link}>{t.nav.home}</Link>
          <Link href="/students" className={link}>{t.nav.students}</Link>
          {!onlyParent && <Link href="/classes" className={link}>{t.nav.classes}</Link>}
          {isAdmin && <Link href="/members" className={link}>{t.nav.members}</Link>}
          {isAdmin && <Link href="/settings" className={link}>{t.nav.settings}</Link>}
          {isAdmin && <Link href="/import" className={link}>{t.import.nav}</Link>}
          {isAdmin && <Link href="/export" className={link}>{t.nav.dataExport}</Link>}
        </div>
        <form action="/logout" method="post" className="shrink-0">
          <button type="submit" className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:border-slate-400">{t.nav.signOut}</button>
        </form>
      </div>
    </nav>
  );
}
