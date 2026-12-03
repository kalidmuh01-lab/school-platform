import Link from "next/link";
import type { IconName } from "@/components/Icon";
import { LinkRow, Panel, Stat } from "@/components/Panel";
import { getDictionary } from "@/i18n";
import { getStartedSteps, loadGetStartedCounts } from "@/lib/get-started";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { StatusBadge } from "../platform/ui";

type Supa = Awaited<ReturnType<typeof requireAccess>>["supabase"];
/** Row count under the user's own RLS (head request, no rows sent). */
/** ISO time h hours ago (outside the component body, so render stays pure for the linter). */
function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3600e3).toISOString();
}

async function count(q: PromiseLike<{ count: number | null }>): Promise<number> {
  return (await q).count ?? 0;
}

// Layout: greeting on top, then the work area (panels) and a right-hand column with small widgets.
// The menu and Sign out are in the shared menu (AppNav).
export default async function DashboardPage() {
  const { tenant, roles, supabase, userId } = await requireAccess();
  const t = getDictionary(tenantLocale(tenant));
  const d = t.dashboard;
  const isAdmin = roles.includes("school_admin");
  const isTeacher = roles.includes("teacher");
  const onlyParent = roles.length === 1 && roles[0] === "parent";
  const { data: me } = userId
    ? await supabase.from("profiles").select("full_name").eq("user_id", userId).maybeSingle()
    : { data: null };
  const firstName = (me?.full_name ?? "").trim().split(/\s+/)[0] ?? "";
  const greeting = firstName ? d.hello.replace("{name}", firstName) : d.helloNoName;
  const today = new Intl.DateTimeFormat(tenantLocale(tenant) === "sw" ? "sw-KE" : "en-GB", { weekday: "long", day: "numeric", month: "long" }).format(new Date());

  const header = (title: string) => (
    <header className="flex flex-col gap-1">
      <p className="text-slate-600">{greeting}</p>
      <h1 className="hero-title text-2xl font-semibold sm:text-3xl">{title}</h1>
      <p data-testid="roles" className="text-sm text-slate-600">
        {d.yourRoles} {roles.length ? roles.map((r) => t.roles[r]).join(", ") : t.roles.super_admin}
      </p>
    </header>
  );

  if (tenant.kind === "admin") return <PlatformHome supabase={supabase} t={t} header={header(t.login.platformAdmin)} today={today} />;
  if (tenant.kind !== "school") return null;
  const school = tenant.schoolId;

  const setup = isAdmin ? getStartedSteps(await loadGetStartedCounts(supabase, school)) : null;
  const shortcuts: { href: string; label: string; hint: string; icon: IconName; show: boolean }[] = [
    { href: "/students", label: t.nav.students, hint: onlyParent ? d.childrenHint : d.studentsHint, icon: "students", show: !onlyParent },
    { href: "/classes", label: t.nav.classes, hint: d.classesHint, icon: "classes", show: !onlyParent },
    { href: "/members", label: t.nav.members, hint: d.membersHint, icon: "people", show: isAdmin },
    { href: "/import", label: t.import.nav, hint: d.importHint, icon: "import", show: isAdmin },
    { href: "/settings", label: t.nav.settings, hint: d.settingsHint, icon: "settings", show: isAdmin },
    { href: "/year-end", label: t.nav.yearEnd, hint: d.yearEndHint, icon: "yearEnd", show: isAdmin },
    { href: "/export", label: t.nav.dataExport, hint: d.exportHint, icon: "export", show: isAdmin },
  ];

  const [students, classes, teachers, parents, myClasses, children] = await Promise.all([
    isAdmin ? count(supabase.from("students").select("id", { count: "exact", head: true }).eq("school_id", school).eq("status", "active")) : 0,
    isAdmin ? count(supabase.from("classes").select("id", { count: "exact", head: true }).eq("school_id", school)) : 0,
    isAdmin ? count(supabase.from("memberships").select("id", { count: "exact", head: true }).eq("school_id", school).eq("role", "teacher").eq("status", "active")) : 0,
    isAdmin ? count(supabase.from("memberships").select("id", { count: "exact", head: true }).eq("school_id", school).eq("role", "parent").eq("status", "active")) : 0,
    isTeacher && !isAdmin
      ? supabase.from("classes").select("id, name, grade_levels(name)", { count: "exact" }).eq("school_id", school).order("name").limit(8)
      : null,
    roles.includes("parent")
      ? supabase.from("students").select("id, first_name, last_name, admission_number", { count: "exact" }).eq("school_id", school).order("last_name").limit(10)
      : null,
  ]);
  type ClassRow = { id: string; name: string; grade_levels: { name: string } | { name: string }[] | null };
  const gradeName = (g: ClassRow["grade_levels"]) => (Array.isArray(g) ? g[0]?.name : g?.name) ?? "";

  return (
    <main className="board mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
      {header(tenant.name)}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          {setup && !setup.allDone && (
            <Panel title={t.getStarted.title} testId="get-started">
              <p className="mb-2 text-sm text-slate-600">{t.getStarted.intro.replace("{done}", String(setup.doneCount))}</p>
              <ol className="flex flex-col divide-y divide-slate-100">
                {setup.steps.map((s, i) => (
                  <li key={s.key} data-testid={`step-${s.key}`} data-done={s.done ? "true" : "false"} className="flex items-center justify-between gap-3 py-2">
                    <Link href={s.href} className="underline underline-offset-2">{i + 1}. {t.getStarted[s.key]}</Link>
                    <span className={s.done ? "rounded-full bg-green-50 px-2.5 py-0.5 text-sm font-medium text-green-800" : "rounded-full bg-slate-100 px-2.5 py-0.5 text-sm text-slate-600"}>{s.done ? t.getStarted.done : t.getStarted.todo}</span>
                  </li>
                ))}
              </ol>
            </Panel>
          )}

          {myClasses && (
            <Panel title={d.myClasses} action={{ href: "/classes", label: d.seeAll }}>
              {(myClasses.data ?? []).length === 0 ? <p className="py-2 text-slate-600">{d.nothingYet}</p> : (
                <div className="flex flex-col">
                  {(myClasses.data as ClassRow[]).map((c) => (
                    <LinkRow key={c.id} href={`/classes/${c.id}`} label={c.name} hint={gradeName(c.grade_levels)} icon="classes" />
                  ))}
                </div>
              )}
            </Panel>
          )}

          {children && (
            <Panel title={d.myChildren} action={{ href: "/students", label: d.seeAll }}>
              {(children.data ?? []).length === 0 ? <p className="py-2 text-slate-600">{d.nothingYet}</p> : (
                <div className="flex flex-col">
                  {(children.data ?? []).map((s) => (
                    <LinkRow key={s.id} href={`/students/${s.id}`} label={`${s.first_name} ${s.last_name}`} hint={`${d.childrenHint} · ${s.admission_number}`} icon="students" />
                  ))}
                </div>
              )}
            </Panel>
          )}

          {shortcuts.some((x) => x.show) && (
            <Panel title={d.shortcuts}>
              <nav aria-label={d.shortcuts} className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-4">
                {shortcuts.filter((x) => x.show).map((x) => <LinkRow key={x.href} href={x.href} label={x.label} hint={x.hint} icon={x.icon} />)}
              </nav>
            </Panel>
          )}
        </div>

        <aside aria-label={d.atAGlance} className="order-first flex flex-col gap-3 lg:order-none">
          <p className="text-sm font-medium text-slate-600">{d.today}: {today}</p>
          {isAdmin && (
            <div className="grid grid-cols-2 gap-3">
              <Stat label={d.statStudents} value={students} href="/students" />
              <Stat label={d.statClasses} value={classes} href="/classes" />
              <Stat label={d.statTeachers} value={teachers} href="/members" />
              <Stat label={d.statParents} value={parents} href="/members" />
            </div>
          )}
          {myClasses && <Stat label={d.statMyClasses} value={myClasses.count ?? 0} href="/classes" />}
          {children && <Stat label={d.statChildren} value={children.count ?? 0} href="/students" />}
        </aside>
      </div>
    </main>
  );
}

async function PlatformHome({ supabase, t, header, today }: {
  supabase: Supa; t: ReturnType<typeof getDictionary>; header: React.ReactNode; today: string;
}) {
  const d = t.dashboard;
  const p = t.platform;
  const since = hoursAgo(24);
  const byStatus = (s: string) => count(supabase.from("schools").select("id", { count: "exact", head: true }).eq("status", s));
  const [overview, active, suspended, leaving, errors] = await Promise.all([
    supabase.rpc("school_overview", { p_search: null, p_limit: 8, p_offset: 0 }),
    byStatus("active"), byStatus("suspended"), byStatus("leaving"),
    count(supabase.from("error_log").select("id", { count: "exact", head: true }).gte("created_at", since)),
  ]);
  type Row = { id: string; name: string; status: string; hostname: string | null; slug: string; students: number; total: number };
  const rows = (overview.data ?? []) as Row[];
  const total = rows[0]?.total ?? 0;

  return (
    <main className="board mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
      {header}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel title={d.recentSchools} action={{ href: "/platform/schools", label: d.seeAll }}>
            {rows.length === 0 ? <p className="py-2 text-slate-600">{p.schools.empty}</p> : (
              <div className="overflow-x-auto">
                <table>
                  <thead><tr><th>{p.schools.name}</th><th>{p.schools.status}</th><th className="hidden text-right sm:table-cell">{p.schools.students}</th></tr></thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <Link href={`/platform/schools/${r.id}`} className="font-medium hover:underline">{r.name}</Link>
                          <span className="block text-sm text-slate-600">{r.hostname ?? r.slug}</span>
                        </td>
                        <td><StatusBadge status={r.status} t={t} /></td>
                        <td className="hidden text-right sm:table-cell">{r.students}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
        <aside aria-label={d.atAGlance} className="order-first flex flex-col gap-3 lg:order-none">
          <p className="text-sm font-medium text-slate-600">{d.today}: {today}</p>
          <Link href="/platform/schools/new" className="rounded-lg bg-slate-900 px-4 py-3 text-center font-medium text-white hover:bg-slate-800">{p.schools.new}</Link>
          <div className="grid grid-cols-2 gap-3">
            <Stat label={d.statSchools} value={total} href="/platform/schools" />
            <Stat label={p.status.active} value={active} />
            <Stat label={p.status.suspended} value={suspended} tone={suspended ? "warn" : "plain"} />
            <Stat label={p.status.leaving} value={leaving} tone={leaving ? "bad" : "plain"} />
          </div>
          <Stat label={d.statErrors24h} value={errors} tone={errors ? "bad" : "plain"} href="/platform/errors" />
        </aside>
      </div>
    </main>
  );
}
