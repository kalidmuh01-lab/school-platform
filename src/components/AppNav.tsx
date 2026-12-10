import Link from "next/link";
import { FocusAware } from "@/components/FocusAware";
import { BrandMark, Icon } from "@/components/Icon";
import { LangSwitch } from "@/components/LangSwitch";
import { MoreMenu, NavLinks, type NavItem } from "@/components/NavLinks";
import type { Role } from "@/lib/access";
import { getDictionary, type Locale } from "@/i18n";
import { createClient } from "@/lib/supabase/server";
import { tenantLocale } from "@/lib/tenant";
import { getTenant } from "@/lib/tenant-server";

/** How many links fit in the phone tab bar next to the last slot (Sign out or More) at 360 px. */
const PHONE_TABS = 4;

/**
 * Shared menu on every page of a school domain, shown only to a signed-in member.
 * Only links; every page still checks access itself (requireAccess + RLS).
 */
export async function AppNav() {
  const tenant = await getTenant();
  if (tenant.kind !== "school" && tenant.kind !== "admin") return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return null;
  if (tenant.kind === "admin") {
    // Platform console: only a super admin gets the menu (every page checks access again).
    const { data: profile } = await supabase.from("profiles").select("is_super_admin").eq("user_id", userId).maybeSingle();
    if (profile?.is_super_admin !== true) return null;
    const t = getDictionary("en");
    return (
      <Rail label={t.nav.menu} homeName={t.login.platformAdmin} signOut={t.nav.signOut} items={[
        { href: "/dashboard", label: t.nav.home, icon: "home" },
        { href: "/platform/schools", label: t.platform.nav.schools, icon: "school" },
        { href: "/platform/affiliates", label: t.affiliates.nav, icon: "people" },
        { href: "/platform/affiliates/applications", label: t.affiliateApplications.nav, icon: "import" },
        { href: "/platform/affiliates/leads", label: t.affiliateLeads.nav, icon: "school" },
        { href: "/platform/errors", label: t.platform.nav.errors, icon: "alert" },
      ]} />
    );
  }
  const { data: rows } = await supabase.from("memberships").select("role")
    .eq("school_id", tenant.schoolId).eq("user_id", userId).eq("status", "active");
  const roles = [...new Set((rows ?? []).map((r) => r.role as Role))];
  if (roles.length === 0) return null;
  const t = getDictionary(tenantLocale(tenant));
  const isAdmin = roles.includes("school_admin");
  const onlyParent = roles.length === 1 && roles[0] === "parent";
  const items: NavItem[] = [
    { href: "/dashboard", label: t.nav.home, icon: "home" },
    // A parent only sees their own children, so the tab says so.
    { href: "/students", label: onlyParent ? t.dashboard.myChildren : t.nav.students, icon: "students" },
    ...(!onlyParent ? [{ href: "/classes", label: t.nav.classes, icon: "classes" } as NavItem] : []),
    ...(isAdmin ? ([
      { href: "/members", label: t.nav.members, icon: "people" },
      { href: "/import", label: t.import.nav, icon: "import" },
      { href: "/export", label: t.nav.dataExport, icon: "export" },
      { href: "/settings", label: t.nav.settings, icon: "settings" },
    ] as NavItem[]) : []),
  ];

  return <Rail label={t.nav.menu} homeName={tenant.name} signOut={t.nav.signOut} more={t.nav.more} items={items} lang={{ current: tenantLocale(tenant), label: t.nav.language }} />;
}

/**
 * Phones: the school name on top and a white tab bar at the bottom. With more than PHONE_TABS
 * links (school admin), the bar shows the first ones and a "More" tab with the rest and Sign out.
 * From lg: a white sidebar on the left with the brand mark, the school name and a labelled link
 * per page; Sign out at the bottom. One nav element for every size.
 */
function Rail({ label, homeName, signOut, more, items, lang }: {
  label: string; homeName: string; signOut: string; items: NavItem[];
  /** Label of the phone "More" tab; without it the bar shows every link (platform console). */
  more?: string;
  /** EN/SO switch, on school domains only (the platform console is English). */
  lang?: { current: Locale; label: string };
}) {
  const collapse = more !== undefined && items.length > PHONE_TABS;
  const focus = (
    <header className="flex items-center gap-2.5 border-b border-slate-200 bg-white px-4 py-3 print:hidden sm:px-6">
      <BrandMark className="size-7 shrink-0" />
      <span className="min-w-0 truncate font-display text-lg font-extrabold">{homeName}</span>
      <span className="ml-auto flex shrink-0 items-center gap-2">
        {lang && <LangSwitch current={lang.current} label={lang.label} className="inline-flex" />}
        <form action="/logout" method="post">
          <button type="submit" className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900">
            <Icon name="signOut" className="size-5 shrink-0" />
            <span className="sr-only sm:not-sr-only">{signOut}</span>
          </button>
        </form>
      </span>
    </header>
  );
  return (
    <FocusAware focus={focus}>
      <header className="app-top flex items-center gap-2.5 border-b border-slate-200 bg-white px-4 py-3 print:hidden lg:hidden">
        <BrandMark className="size-7 shrink-0" />
        <span className="truncate font-display text-lg font-extrabold">{homeName}</span>
        {lang && <LangSwitch current={lang.current} label={lang.label} className="ml-auto inline-flex" />}
      </header>
      <nav aria-label={label}
        className="app-rail fixed inset-x-0 bottom-0 z-20 flex items-stretch gap-1 overflow-x-auto border-t border-slate-200 bg-white px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] print:hidden lg:inset-y-0 lg:right-auto lg:w-64 lg:flex-col lg:gap-1 lg:overflow-x-visible lg:overflow-y-auto lg:border-t-0 lg:border-r lg:px-4 lg:py-6">
        <Link href="/dashboard" className="mb-5 hidden items-center gap-3 rounded-2xl px-2.5 py-1 lg:flex">
          <BrandMark className="size-9 shrink-0" />
          <span className="min-w-0 truncate font-display text-lg leading-tight font-extrabold text-slate-900">{homeName}</span>
        </Link>
        <NavLinks items={items} phoneTabs={collapse ? PHONE_TABS : undefined} />
        {collapse && <MoreMenu items={items.slice(PHONE_TABS)} label={more} signOut={signOut} />}
        {lang && <LangSwitch current={lang.current} label={lang.label} className="mt-auto mb-2 hidden self-start lg:inline-flex" />}
        <form action="/logout" method="post" className={`shrink-0 ${collapse ? "hidden lg:block " : ""}${lang ? "" : "lg:mt-auto "}lg:border-t lg:border-slate-200 lg:pt-3`}>
          <button type="submit" className="flex h-full min-h-12 min-w-[4.5rem] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 text-[13px] font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 lg:w-full lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-[15px]">
            <Icon name="signOut" className="size-[22px] shrink-0" />
            <span>{signOut}</span>
          </button>
        </form>
      </nav>
    </FocusAware>
  );
}
