import Link from "next/link";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { getStartedSteps, loadGetStartedCounts } from "@/lib/get-started";

// Sign out and the main menu are in the shared menu (AppNav) on every page.
export default async function DashboardPage() {
  const { tenant, roles, supabase } = await requireAccess();
  const t = getDictionary(tenantLocale(tenant));
  const title = tenant.kind === "school" ? tenant.name : t.login.platformAdmin;
  const isAdmin = roles.includes("school_admin");
  const onlyParent = roles.length === 1 && roles[0] === "parent";
  const tiles = [
    { href: "/students", label: t.nav.students, hint: onlyParent ? t.dashboard.childrenHint : t.dashboard.studentsHint, show: true },
    { href: "/classes", label: t.nav.classes, hint: t.dashboard.classesHint, show: !onlyParent },
    { href: "/members", label: t.nav.members, hint: t.dashboard.membersHint, show: isAdmin },
    { href: "/settings", label: t.nav.settings, hint: t.dashboard.settingsHint, show: isAdmin },
    { href: "/year-end", label: t.nav.yearEnd, hint: t.dashboard.yearEndHint, show: isAdmin },
    { href: "/export", label: t.nav.dataExport, hint: t.dashboard.exportHint, show: isAdmin },
  ].filter((x) => x.show);
  // "Get started" for school admins until every step is done (checked from real data on each load).
  const setup = isAdmin && tenant.kind === "school" ? getStartedSteps(await loadGetStartedCounts(supabase, tenant.schoolId)) : null;

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-8 sm:px-10 sm:py-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="hero-title text-3xl font-semibold sm:text-4xl">{title}</h1>
          <p data-testid="roles" className="text-slate-600">
            {t.dashboard.yourRoles}{" "}
            {roles.length ? roles.map((r) => t.roles[r]).join(", ") : t.roles.super_admin}
          </p>
        </div>
        {tenant.kind !== "school" && (
          <form action="/logout" method="post">
            <button type="submit" className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm">{t.dashboard.signOut}</button>
          </form>
        )}
      </header>
      {setup && !setup.allDone && (
        <section data-testid="get-started" aria-labelledby="get-started-title" className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5 sm:p-6">
          <h2 id="get-started-title" className="text-lg font-semibold">{t.getStarted.title}</h2>
          <p className="text-sm text-slate-600">{t.getStarted.intro.replace("{done}", String(setup.doneCount))}</p>
          <ol className="flex flex-col gap-2">
            {setup.steps.map((s, i) => (
              <li key={s.key} data-testid={`step-${s.key}`} data-done={s.done ? "true" : "false"} className="flex items-center justify-between gap-3">
                <Link href={s.href} className="underline underline-offset-2">{i + 1}. {t.getStarted[s.key]}</Link>
                <span className={s.done ? "text-sm font-medium text-emerald-800" : "text-sm text-slate-600"}>{s.done ? t.getStarted.done : t.getStarted.todo}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {tenant.kind === "school" && (
        <ul className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-2">
          {tiles.map((x) => (
            <li key={x.href} className="bg-white">
              <Link href={x.href} className="flex h-full flex-col gap-1 p-5 hover:bg-slate-50 sm:p-6">
                <span className="text-lg font-semibold">{x.label}</span>
                <span className="text-sm text-slate-600">{x.hint}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
