import Link from "next/link";
import { Icon, type IconName } from "@/components/Icon";
import { LinkRow, Panel, Stat } from "@/components/Panel";
import { cutList, fetchAll } from "@/lib/paging";
import { classLabel } from "@/lib/class-label";
import { one } from "@/lib/rel";
import { getDictionary } from "@/i18n";
import { canEdit, myAssignments } from "@/lib/class-access";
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
type ClassRow = { id: string; name: string; grade_levels: { name: string; sort_order: number } | { name: string; sort_order: number }[] | null };
type Dict = ReturnType<typeof getDictionary>;
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));
const PRESENT = new Set(["present", "late"]);

// Layout (brand mockup "Hav & sand"): greeting and actions on top, a row of number tiles, then the
// work area (attendance, classes or children) and a right-hand column (needs you, recent activity).
// The menu and Sign out are in the shared menu (AppNav). Every read is the user's own session (RLS).
export default async function DashboardPage() {
  const { tenant, roles, supabase, userId } = await requireAccess();
  const t = getDictionary(tenantLocale(tenant));
  const d = t.dashboard;
  const isAdmin = roles.includes("school_admin");
  const isTeacher = roles.includes("teacher");
  const { data: me } = userId
    ? await supabase.from("profiles").select("full_name").eq("user_id", userId).maybeSingle()
    : { data: null };
  const firstName = (me?.full_name ?? "").trim().split(/\s+/)[0] ?? "";
  const greeting = firstName ? d.hello.replace("{name}", firstName) : d.helloNoName;
  const today = new Intl.DateTimeFormat(tenantLocale(tenant) === "so" ? "so-KE" : "en-GB", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  const day = new Date().toISOString().slice(0, 10);

  const header = (title: string, actions?: React.ReactNode) => (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="hero-title font-display text-3xl font-black sm:text-4xl">{title}</h1>
        <p className="text-slate-600">
          {today} · <span data-testid="roles">{d.yourRoles} {roles.length ? roles.map((r) => t.roles[r]).join(", ") : t.roles.super_admin}</span>
        </p>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );

  if (tenant.kind === "admin") return <PlatformHome supabase={supabase} t={t} header={header(t.login.platformAdmin)} />;
  if (tenant.kind !== "school") return null;
  const school = tenant.schoolId;

  const setup = isAdmin ? getStartedSteps(await loadGetStartedCounts(supabase, school)) : null;
  const shortcuts: { href: string; label: string; hint: string; icon: IconName; show: boolean }[] = [
    { href: "/members", label: t.nav.members, hint: d.membersHint, icon: "people", show: isAdmin },
    { href: "/import", label: t.import.nav, hint: d.importHint, icon: "import", show: isAdmin },
    { href: "/settings", label: t.nav.settings, hint: d.settingsHint, icon: "settings", show: isAdmin },
    { href: "/year-end", label: t.nav.yearEnd, hint: d.yearEndHint, icon: "yearEnd", show: isAdmin },
    { href: "/export", label: t.nav.dataExport, hint: d.exportHint, icon: "export", show: isAdmin },
  ];

  const main = isAdmin ? await AdminHome({ supabase, t, school, day })
    : isTeacher ? await TeacherHome({ supabase, t, school, day, userId })
    : roles.includes("parent") ? await ParentHome({ supabase, t, school, day })
    : null;

  const actions = isAdmin ? (
    <>
      <Link href="/members" className="inline-flex min-h-11 items-center rounded-full border-2 border-slate-200 bg-white px-5 font-bold text-slate-900 hover:border-slate-300">{d.inviteTeacher}</Link>
      <Link href="/students/new" className="bg-primary inline-flex min-h-11 items-center font-bold text-white">{d.addStudent}</Link>
    </>
  ) : undefined;

  return (
    <main className="board mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
      {header(greeting, actions)}
      {main?.tiles && <section aria-label={d.atAGlance} className="grid grid-cols-2 gap-3 lg:grid-cols-4">{main.tiles}</section>}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          {setup && !setup.allDone && (
            <Panel title={t.getStarted.title} testId="get-started">
              <p className="mb-2 text-sm text-slate-600">{t.getStarted.intro.replace("{done}", String(setup.doneCount))}</p>
              <ol className="flex flex-col gap-2">
                {setup.steps.map((s, i) => (
                  <li key={s.key} data-testid={`step-${s.key}`} data-done={s.done ? "true" : "false"} className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3">
                    <Link href={s.href} className="font-semibold underline underline-offset-2">{i + 1}. {t.getStarted[s.key]}</Link>
                    <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold whitespace-nowrap ${s.done ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-900"}`}>{s.done ? t.getStarted.done : t.getStarted.todo}</span>
                  </li>
                ))}
              </ol>
            </Panel>
          )}
          {main?.work}
          {shortcuts.some((x) => x.show) && (
            <Panel title={d.shortcuts}>
              <div className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-4">
                {shortcuts.filter((x) => x.show).map((x) => <LinkRow key={x.href} href={x.href} label={x.label} hint={x.hint} icon={x.icon} />)}
              </div>
            </Panel>
          )}
        </div>
        {main?.side && <aside aria-label={d.needsYou} className="flex min-w-0 flex-col gap-6">{main.side}</aside>}
      </div>
    </main>
  );
}

type HomeArgs = { supabase: Supa; t: Dict; school: string; day: string; userId?: string };
type HomeParts = { tiles?: React.ReactNode; work?: React.ReactNode; side?: React.ReactNode };

/** A parent with no children linked: say why the list is empty and who can fix it. */
function NoChildren({ text }: { text: string }) {
  return (
    <p data-testid="no-children" className="flex items-start gap-3 rounded-2xl bg-slate-50 p-4 text-slate-700">
      <Icon name="students" className="mt-0.5 size-5 shrink-0 text-primary-dark" />
      {text}
    </p>
  );
}

function StatusChip({ done, t }: { done: boolean; t: Dict }) {
  return done
    ? <span className="shrink-0 rounded-full bg-green-50 px-3 py-1 text-sm font-bold whitespace-nowrap text-green-800">{t.dashboard.statusDone}</span>
    : <span className="shrink-0 rounded-full bg-amber-50 px-3 py-1 text-sm font-bold whitespace-nowrap text-amber-900">{t.dashboard.statusNotMarked}</span>;
}

/** School admin: today's attendance for every class of the active year, what needs doing, latest changes. */
async function AdminHome({ supabase, t, school, day }: HomeArgs): Promise<HomeParts> {
  const d = t.dashboard;
  const { data: year } = await supabase.from("academic_years").select("id").eq("school_id", school).eq("status", "active").maybeSingle();
  const [students, teachers, parents, invited, classesRes, enrolled, marks, activity] = await Promise.all([
    count(supabase.from("students").select("id", { count: "exact", head: true }).eq("school_id", school).eq("status", "active")),
    count(supabase.from("memberships").select("id", { count: "exact", head: true }).eq("school_id", school).eq("role", "teacher").eq("status", "active")),
    count(supabase.from("memberships").select("id", { count: "exact", head: true }).eq("school_id", school).eq("role", "parent").eq("status", "active")),
    count(supabase.from("memberships").select("id", { count: "exact", head: true }).eq("school_id", school).eq("status", "invited")),
    year ? supabase.from("classes").select("id, name, grade_levels(name, sort_order)").eq("school_id", school).eq("academic_year_id", year.id).order("name").limit(201) : null,
    year ? fetchAll<{ class_id: string }>((from, to) => supabase.from("enrollments").select("class_id").eq("school_id", school).eq("academic_year_id", year.id).order("id").range(from, to)) : null,
    fetchAll<{ class_id: string; status: string }>((from, to) => supabase.from("attendance_records").select("class_id, status").eq("school_id", school).eq("date", day).order("id").range(from, to)),
    supabase.from("audit_log").select("id, action, table_name, created_at").eq("school_id", school).in("action", ["insert", "update", "delete"]).order("created_at", { ascending: false }).limit(5),
  ]);
  const { rows: classes, cut } = cutList((classesRes?.data ?? []) as ClassRow[], 200);
  const sortKey = (c: ClassRow) => one(c.grade_levels)?.sort_order ?? 0;
  classes.sort((a, b) => sortKey(a) - sortKey(b) || a.name.localeCompare(b.name));
  const size = new Map<string, number>();
  for (const e of enrolled?.rows ?? []) size.set(e.class_id, (size.get(e.class_id) ?? 0) + 1);
  const present = new Map<string, number>();
  const marked = new Set<string>();
  for (const r of marks.rows) {
    marked.add(r.class_id);
    if (PRESENT.has(r.status)) present.set(r.class_id, (present.get(r.class_id) ?? 0) + 1);
  }
  const withStudents = classes.filter((c) => (size.get(c.id) ?? 0) > 0);
  const notMarked = withStudents.filter((c) => !marked.has(c.id));
  const totalEnrolled = withStudents.reduce((n, c) => n + (size.get(c.id) ?? 0), 0);
  const totalPresent = [...present.values()].reduce((n, v) => n + v, 0);
  const pct = totalEnrolled ? Math.round((totalPresent / totalEnrolled) * 100) : 0;
  const listCut = cut || Boolean(enrolled?.cut) || marks.cut;

  const tiles = (
    <>
      <Stat label={d.statStudents} value={students} href="/students" />
      {/* No mark yet today: a neutral dash, not a green 0%. */}
      <Stat label={d.presentToday} value={marked.size ? `${pct}%` : "–"} tone={marked.size ? "good" : undefined} hint={fill(d.presentOf, { n: totalPresent, total: totalEnrolled })} />
      {/* Unmarked classes are listed under "Needs you"; this tile counts the year's classes. */}
      <Stat label={d.statClasses} value={classes.length} href="/classes" />
      <Stat label={d.statTeachers} value={teachers} href="/members" hint={fill(d.parentsCount, { n: parents })} />
    </>
  );

  const work = (
    <Panel title={d.attendanceToday} action={{ href: "/classes", label: d.seeAll }}>
      {withStudents.length === 0 ? <p className="py-2 text-slate-600">{d.nothingYet}</p> : (
        <>
        {/* Phones: one row per class, nothing to scroll sideways. */}
        <ul className="flex flex-col gap-2 sm:hidden" data-testid="attendance-today-list">
          {withStudents.map((c) => (
            <li key={c.id}>
              <Link href={`/classes/${c.id}/attendance`} className="flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-2.5 hover:bg-primary-tint">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-semibold">{classLabel(c.name, c.grade_levels)}</span>
                  <span className="text-sm text-slate-600 tabular-nums">{d.colPresent}: {marked.has(c.id) ? `${present.get(c.id) ?? 0} / ${size.get(c.id) ?? 0}` : "–"}</span>
                </span>
                <StatusChip done={marked.has(c.id)} t={t} />
              </Link>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto sm:block">
          <table className="min-w-[24rem]">
            <thead><tr><th>{d.colClass}</th><th>{d.colPresent}</th><th>{d.colStatus}</th></tr></thead>
            <tbody>
              {withStudents.map((c) => (
                <tr key={c.id}>
                  <td><Link href={`/classes/${c.id}/attendance`} className="inline-flex min-h-11 items-center font-semibold hover:underline">{classLabel(c.name, c.grade_levels)}</Link></td>
                  <td className="tabular-nums">{marked.has(c.id) ? `${present.get(c.id) ?? 0} / ${size.get(c.id) ?? 0}` : "–"}</td>
                  <td><StatusChip done={marked.has(c.id)} t={t} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
      {listCut && <p role="status" className="mt-2 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">{t.classes.listCut}</p>}
    </Panel>
  );

  const todo: { href: string; label: string }[] = [
    ...(invited ? [{ href: "/members", label: invited === 1 ? d.invitesPendingOne : fill(d.invitesPending, { n: invited }) }] : []),
    ...(notMarked.length ? [{ href: "/classes", label: notMarked.length === 1 ? d.classesNotMarkedOne : fill(d.classesNotMarked, { n: notMarked.length }) }] : []),
  ];
  const tables = d.tables as Record<string, string>;
  const acts = d.activity as Record<string, string>;
  const side = (
    <>
      <Panel title={d.needsYou}>
        {todo.length === 0 ? <p className="text-slate-600">{d.nothingNeeded}</p> : (
          <div className="flex flex-col gap-2">
            {todo.map((x) => (
              <Link key={x.label} href={x.href} className="flex items-center justify-between gap-3 rounded-2xl bg-amber-50 px-4 py-3 font-bold text-amber-900 hover:underline">
                {x.label}<span aria-hidden>›</span>
              </Link>
            ))}
          </div>
        )}
      </Panel>
      <Panel title={d.recentActivity}>
        {(activity.data ?? []).length === 0 ? <p className="text-slate-600">{d.noActivity}</p> : (
          <ul className="flex flex-col gap-3">
            {(activity.data ?? []).map((a) => (
              <li key={a.id} className="flex flex-col">
                <span>{tables[a.table_name ?? ""] ?? tables.other}: {acts[a.action] ?? a.action}</span>
                <span className="text-sm text-slate-600">{new Date(a.created_at).toISOString().slice(0, 16).replace("T", " ")}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
  return { tiles, work, side };
}

/**
 * Teacher: the classes the admin assigned to them (this year), with today's attendance status.
 * Every member may read all class names (RLS), so the list is narrowed to the teacher's own
 * assignments; "Take attendance" only where the assignment allows editing.
 */
async function TeacherHome({ supabase, t, school, day, userId }: HomeArgs): Promise<HomeParts> {
  const d = t.dashboard;
  const mine = userId ? await myAssignments(supabase, school, userId) : [];
  const own = [...new Set(mine.map((a) => a.class_id))];
  const res = own.length
    ? await supabase.from("classes").select("id, name, grade_levels(name, sort_order), academic_years!inner(status)", { count: "exact" })
      .eq("school_id", school).eq("academic_years.status", "active").in("id", own).order("name").limit(8)
    : { data: [], count: 0 };
  const classes = (res.data ?? []) as ClassRow[];
  const ids = classes.map((c) => c.id);
  const { data: marks } = ids.length
    ? await supabase.from("attendance_records").select("class_id").eq("school_id", school).eq("date", day).in("class_id", ids).limit(5000)
    : { data: [] as { class_id: string }[] };
  const marked = new Set((marks ?? []).map((m) => m.class_id));
  // Only classes this teacher marks count as waiting (view-only ones are someone else's job).
  const open = classes.filter((c) => canEdit(mine, c.id) && !marked.has(c.id)).length;
  const tiles = (
    <>
      <Stat label={d.statMyClasses} value={res.count ?? 0} href="/classes" />
      <Stat label={d.notMarked} value={open} tone={open ? "warn" : "good"} />
    </>
  );
  const work = (
    <Panel title={d.myClasses} action={{ href: "/classes", label: d.seeAll }}>
      {classes.length === 0 ? <p className="py-2 text-slate-600" data-testid="no-own-classes">{t.classes.noOwnClasses}</p> : (
        <ul className="flex flex-col gap-2">
          {classes.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3">
              <span className="flex min-w-0 flex-col">
                <Link href={`/classes/${c.id}`} className="inline-flex min-h-11 items-center self-start font-bold hover:underline">{classLabel(c.name, c.grade_levels)}</Link>
              </span>
              <span className="flex items-center gap-2">
                <StatusChip done={marked.has(c.id)} t={t} />
                {canEdit(mine, c.id)
                  ? <Link href={`/classes/${c.id}/attendance`} className="bg-primary inline-flex min-h-11 items-center text-sm font-bold text-white">{d.takeAttendance}</Link>
                  : <span className="rounded-full bg-sky-50 px-3 py-1 text-sm font-bold text-sky-900">{t.classes.accessView}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
  return { tiles, work };
}

/** Parent: one card per child with today's attendance. */
async function ParentHome({ supabase, t, school, day }: HomeArgs): Promise<HomeParts> {
  const d = t.dashboard;
  const res = await supabase.from("students").select("id, first_name, last_name, admission_number", { count: "exact" }).eq("school_id", school).order("last_name").limit(10);
  const kids = res.data ?? [];
  const ids = kids.map((k) => k.id);
  type Enrol = { student_id: string; classes: { name: string; grade_levels: { name: string } | { name: string }[] | null; academic_years: { status: string } | { status: string }[] | null } | { name: string; grade_levels: { name: string } | { name: string }[] | null; academic_years: { status: string } | { status: string }[] | null }[] | null };
  const [{ data: marks }, { data: enrols }] = ids.length
    ? await Promise.all([
      supabase.from("attendance_records").select("student_id, status").eq("school_id", school).eq("date", day).in("student_id", ids),
      supabase.from("enrollments").select("student_id, classes(name, grade_levels(name), academic_years(status))").eq("school_id", school).in("student_id", ids).limit(ids.length * 10),
    ])
    : [{ data: [] as { student_id: string; status: string }[] }, { data: [] as Enrol[] }];
  const status = new Map((marks ?? []).map((m) => [m.student_id, m.status]));
  // Only this year's class (archived years stay in the records but are not "the child's class").
  const classOf = new Map<string, string>();
  for (const e of (enrols ?? []) as unknown as Enrol[]) {
    const c = one(e.classes);
    if (c && one(c.academic_years)?.status === "active") classOf.set(e.student_id, classLabel(c.name, c.grade_levels));
  }
  const statuses = t.classes.statuses as Record<string, string>;
  const tone = (s: string | undefined) => s === "present" ? "bg-green-50 text-green-800" : s === "late" ? "bg-amber-50 text-amber-900" : s ? "bg-red-50 text-red-800" : "bg-slate-100 text-slate-700";
  const work = (
    <Panel title={d.myChildren} action={kids.length ? { href: "/students", label: d.seeAll } : undefined}>
      {kids.length === 0 ? <NoChildren text={d.noChildrenLinked} /> : (
        <ul className="flex flex-col gap-3">
          {kids.map((k) => {
            const s = status.get(k.id);
            return (
              <li key={k.id}>
                <Link href={`/students/${k.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-slate-50 px-5 py-4 hover:ring-2 hover:ring-slate-200">
                  <span className="flex flex-col">
                    <span className="font-display text-xl font-extrabold">{k.first_name} {k.last_name}</span>
                    <span className="text-sm text-slate-600" data-testid="child-class">{[classOf.get(k.id), k.admission_number].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className={`rounded-full px-3 py-1 text-sm font-bold ${tone(s)}`}>{d.todayLabel}: {s ? statuses[s] ?? s : d.notMarkedYet}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
  return { work };
}

async function PlatformHome({ supabase, t, header }: {
  supabase: Supa; t: ReturnType<typeof getDictionary>; header: React.ReactNode;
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
          <Link href="/platform/schools/new" className="rounded-lg bg-primary px-4 py-3 text-center font-medium text-white hover:bg-primary-dark">{p.schools.new}</Link>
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
