import Link from "next/link";
import { Icon } from "@/components/Icon";
import { NavLinks, type NavItem } from "@/components/NavLinks";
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
  const initial = tenant.name.trim().charAt(0).toUpperCase() || "S";
  const items: NavItem[] = [
    { href: "/dashboard", label: t.nav.home, icon: "home" },
    { href: "/students", label: t.nav.students, icon: "students" },
    ...(!onlyParent ? [{ href: "/classes", label: t.nav.classes, icon: "classes" } as NavItem] : []),
    ...(isAdmin ? ([
      { href: "/members", label: t.nav.members, icon: "people" },
      { href: "/import", label: t.import.nav, icon: "import" },
      { href: "/export", label: t.nav.dataExport, icon: "export" },
      { href: "/settings", label: t.nav.settings, icon: "settings" },
    ] as NavItem[]) : []),
  ];

  // Phones: a navy bar on top that scrolls sideways. From md: a fixed navy rail on the left.
  return (
    <nav aria-label={t.nav.menu}
      className="app-rail sticky top-0 z-20 flex items-center gap-1 overflow-x-auto bg-[color:var(--color-navy)] px-2 py-1.5 text-white print:hidden md:fixed md:inset-y-0 md:left-0 md:w-[5.5rem] md:flex-col md:overflow-x-visible md:overflow-y-auto md:px-2 md:py-3">
      <Link href="/dashboard" className="mr-1 flex shrink-0 items-center rounded-lg p-1 md:mr-0 md:mb-3">
        <span aria-hidden className="grid size-10 place-items-center rounded-lg bg-white text-lg font-semibold text-[color:var(--color-navy)]">{initial}</span>
        <span className="sr-only">{tenant.name}</span>
      </Link>
      <NavLinks items={items} />
      <form action="/logout" method="post" className="ml-auto shrink-0 md:ml-0 md:mt-auto">
        <button type="submit" className="flex flex-col items-center gap-1 rounded-lg px-2 py-2 text-[11px] font-medium text-white/80 hover:bg-white/10 hover:text-white md:w-[4.5rem]">
          <Icon name="signOut" className="size-6" />
          <span>{t.nav.signOut}</span>
        </button>
      </form>
    </nav>
  );
}
