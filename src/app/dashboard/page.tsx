import Link from "next/link";
import { Icon, type IconName } from "@/components/Icon";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { getStartedSteps, loadGetStartedCounts } from "@/lib/get-started";

// Sign out and the main menu are in the shared menu (AppNav) on every page.
export default async function DashboardPage() {
  const { tenant, roles, supabase, userId } = await requireAccess();
  const t = getDictionary(tenantLocale(tenant));
  const title = tenant.kind === "school" ? tenant.name : t.login.platformAdmin;
  const isAdmin = roles.includes("school_admin");
  const onlyParent = roles.length === 1 && roles[0] === "parent";
  const tiles: { href: string; label: string; hint: string; icon: IconName; show: boolean }[] = [
    { href: "/students", label: t.nav.students, hint: onlyParent ? t.dashboard.childrenHint : t.dashboard.studentsHint, icon: "students", show: true },
    { href: "/classes", label: t.nav.classes, hint: t.dashboard.classesHint, icon: "classes", show: !onlyParent },
    { href: "/members", label: t.nav.members, hint: t.dashboard.membersHint, icon: "people", show: isAdmin },
    { href: "/import", label: t.import.nav, hint: t.dashboard.importHint, icon: "import", show: isAdmin },
    { href: "/settings", label: t.nav.settings, hint: t.dashboard.settingsHint, icon: "settings", show: isAdmin },
    { href: "/year-end", label: t.nav.yearEnd, hint: t.dashboard.yearEndHint, icon: "yearEnd", show: isAdmin },
    { href: "/export", label: t.nav.dataExport, hint: t.dashboard.exportHint, icon: "export", show: isAdmin },
  ];
  const shown = tiles.filter((x) => x.show);
  // Card bands: navy shades, so cards are told apart without loud colours.
  const bands = ["#1b2b4b", "#2a55a4", "#34405a", "#3f6ab8", "#22304d", "#4a5670", "#2f4a7d"];
  const { data: me } = userId
    ? await supabase.from("profiles").select("full_name").eq("user_id", userId).maybeSingle()
    : { data: null };
  const firstName = (me?.full_name ?? "").trim().split(/\s+/)[0] ?? "";
  const greeting = firstName ? t.dashboard.hello.replace("{name}", firstName) : t.dashboard.helloNoName;
  // "Get started" for school admins until every step is done (checked from real data on each load).
  const setup = isAdmin && tenant.kind === "school" ? getStartedSteps(await loadGetStartedCounts(supabase, tenant.schoolId)) : null;

  return (
    <main className="board mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          {tenant.kind === "school" && <p className="text-lg text-slate-600">{greeting}</p>}
          <h1 className="hero-title text-3xl font-semibold sm:text-4xl">{title}</h1>
          <p data-testid="roles" className="text-slate-600">
            {t.dashboard.yourRoles}{" "}
            {roles.length ? roles.map((r) => t.roles[r]).join(", ") : t.roles.super_admin}
          </p>
        </div>
      </header>
      {setup && !setup.allDone && (
        <section data-testid="get-started" aria-labelledby="get-started-title" className="flex flex-col gap-3 rounded-xl border border-slate-200 border-l-4 border-l-[color:var(--color-accent)] bg-white p-5 shadow-sm sm:p-6">
          <h2 id="get-started-title" className="text-lg font-semibold">{t.getStarted.title}</h2>
          <p className="text-sm text-slate-600">{t.getStarted.intro.replace("{done}", String(setup.doneCount))}</p>
          <ol className="flex flex-col gap-2">
            {setup.steps.map((s, i) => (
              <li key={s.key} data-testid={`step-${s.key}`} data-done={s.done ? "true" : "false"} className="flex items-center justify-between gap-3">
                <Link href={s.href} className="underline underline-offset-2">{i + 1}. {t.getStarted[s.key]}</Link>
                <span className={s.done ? "rounded-full bg-green-50 px-2.5 py-0.5 text-sm font-medium text-green-800" : "rounded-full bg-slate-100 px-2.5 py-0.5 text-sm text-slate-600"}>{s.done ? t.getStarted.done : t.getStarted.todo}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {tenant.kind === "admin" && (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {([
            { href: "/platform/schools", label: t.platform.nav.schools, hint: t.platform.home.schoolsHint, icon: "school" },
            { href: "/platform/schools/new", label: t.platform.schools.new, hint: t.platform.home.newHint, icon: "plus" },
            { href: "/platform/errors", label: t.platform.nav.errors, hint: t.platform.home.errorsHint, icon: "alert" },
          ] as { href: string; label: string; hint: string; icon: IconName }[]).map((x, i) => (
            <li key={x.href}>
              <Link href={x.href} className="group flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm hover:border-slate-300 hover:shadow-md">
                <span aria-hidden className="flex h-16 items-center px-5 text-white sm:h-24" style={{ background: bands[i % bands.length] }}>
                  <Icon name={x.icon} className="size-10 opacity-90" />
                </span>
                <span className="flex flex-col gap-1 p-5">
                  <span className="text-lg font-semibold text-slate-900 group-hover:text-[color:var(--color-accent)]">{x.label}</span>
                  <span className="text-sm text-slate-600">{x.hint}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {tenant.kind === "school" && (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((x, i) => (
            <li key={x.href}>
              <Link href={x.href} className="group flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm hover:border-slate-300 hover:shadow-md">
                <span aria-hidden className="flex h-16 items-center px-5 text-white sm:h-24" style={{ background: bands[i % bands.length] }}>
                  <Icon name={x.icon} className="size-10 opacity-90" />
                </span>
                <span className="flex flex-col gap-1 p-5">
                  <span className="text-lg font-semibold text-slate-900 group-hover:text-[color:var(--color-accent)]">{x.label}</span>
                  <span className="text-sm text-slate-600">{x.hint}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
