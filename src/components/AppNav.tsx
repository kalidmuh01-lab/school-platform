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
  const link = "rounded px-2 py-1 hover:bg-slate-100";

  return (
    <nav aria-label={t.nav.menu} className="border-b border-slate-200 bg-white print:hidden">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-1 p-2 text-sm sm:gap-2">
        <Link href="/dashboard" className={`${link} font-semibold`}>{t.nav.home}</Link>
        <Link href="/students" className={link}>{t.nav.students}</Link>
        {!onlyParent && <Link href="/classes" className={link}>{t.nav.classes}</Link>}
        {isAdmin && <Link href="/members" className={link}>{t.nav.members}</Link>}
        {isAdmin && <Link href="/settings" className={link}>{t.nav.settings}</Link>}
        {isAdmin && <Link href="/export" className={link}>{t.nav.dataExport}</Link>}
        <form action="/logout" method="post" className="ml-auto">
          <button type="submit" className="rounded border border-slate-400 px-2 py-1">{t.nav.signOut}</button>
        </form>
      </div>
    </nav>
  );
}
