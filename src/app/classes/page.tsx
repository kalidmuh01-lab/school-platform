import Link from "next/link";
import { redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { Icon } from "@/components/Icon";
import { FIELD, Notice, Pill, PILL_OUTLINE, PILL_PRIMARY } from "@/components/Teaching";
import { requireAccess } from "@/lib/session";
import { one } from "@/lib/rel";
import { tenantLocale } from "@/lib/tenant";
import { cutList, fetchAll } from "@/lib/paging";
import { canEdit, chunks, myAssignments } from "@/lib/class-access";
import { createClass } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";

const CLASS_LIMIT = 200;
const count = (n: number, single: string, many: string) => (n === 1 ? single : many).replace("{n}", String(n));

type Rel<T> = T | T[] | null;
type ClassRow = { id: string; name: string; academic_years: Rel<{ name: string; status: string }>; grade_levels: Rel<{ name: string; sort_order: number }> };

export default async function ClassesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { supabase, tenant, roles, userId } = await requireAccess();
  if (tenant.kind !== "school") redirect("/dashboard");
  const t = getDictionary(tenantLocale(tenant));
  const c = t.classes;
  const { error } = await searchParams;
  const isAdmin = roles.includes("school_admin");
  const isTeacher = roles.includes("teacher");
  const school = tenant.schoolId;
  const day = new Date().toISOString().slice(0, 10);

  // Every member sees the class names of the school (RLS); students, marks and edits follow the
  // teacher's assignments. R4: fixed limit, one probe row more so the page can say the list is cut.
  const { data: classRows } = await supabase.from("classes")
    .select("id, name, academic_years(name, status), grade_levels(name, sort_order)")
    .eq("school_id", school).order("name").limit(CLASS_LIMIT + 1);
  const { rows: classes, cut } = cutList(classRows as ClassRow[] | null, CLASS_LIMIT);
  const mine = isTeacher ? await myAssignments(supabase, school, userId, classes.map((x) => x.id)) : [];
  const assigned = new Set(mine.map((a) => a.class_id));
  // Only classes whose students this user may see get counts and today's status.
  const visible = classes.filter((x) => isAdmin || assigned.has(x.id)).map((x) => x.id);
  const [enrolled, marks] = await Promise.all([
    Promise.all(chunks(visible).map((ids) => fetchAll<{ class_id: string }>((from, to) =>
      supabase.from("enrollments").select("class_id").eq("school_id", school).in("class_id", ids).order("id").range(from, to)))),
    Promise.all(chunks(visible).map((ids) => fetchAll<{ class_id: string }>((from, to) =>
      supabase.from("attendance_records").select("class_id").eq("school_id", school).eq("date", day).in("class_id", ids).order("id").range(from, to)))),
  ]);
  const size = new Map<string, number>();
  for (const e of enrolled.flatMap((r) => r.rows)) size.set(e.class_id, (size.get(e.class_id) ?? 0) + 1);
  const marked = new Set(marks.flatMap((r) => r.rows).map((m) => m.class_id));
  const listCut = cut || [...enrolled, ...marks].some((r) => r.cut);

  const [{ data: years }, { data: levels }] = isAdmin
    ? await Promise.all([
        supabase.from("academic_years").select("id, name").eq("school_id", school).eq("status", "active").order("starts_on", { ascending: false }),
        supabase.from("grade_levels").select("id, name, programs(name)").eq("school_id", school).order("sort_order"),
      ])
    : [{ data: [] }, { data: [] }];

  // Active year first, then by grade, then by name. Teachers: their own classes on top.
  const key = (x: ClassRow) => [one(x.academic_years)?.status === "active" ? 0 : 1, one(x.grade_levels)?.sort_order ?? 0] as const;
  const sorted = [...classes].sort((a, b) => {
    const [ya, ga] = key(a); const [yb, gb] = key(b);
    return ya - yb || ga - gb || a.name.localeCompare(b.name);
  });
  const own = isAdmin ? sorted : sorted.filter((x) => assigned.has(x.id));
  const others = isAdmin ? [] : sorted.filter((x) => !assigned.has(x.id));

  const card = (x: ClassRow) => {
    const year = one(x.academic_years);
    const level = one(x.grade_levels)?.name ?? "";
    const archived = year?.status !== "active";
    const sees = isAdmin || assigned.has(x.id);
    const edit = !archived && (isAdmin || canEdit(mine, x.id));
    const viewOnly = sees && !archived && !edit;
    const n = size.get(x.id) ?? 0;
    return (
      <li key={x.id} className="relative flex flex-col gap-4 rounded-3xl bg-white p-5 hover:ring-2 hover:ring-slate-200">
        <div className="flex items-start gap-3">
          <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary-tint text-primary-dark">
            <Icon name="classes" className="size-5" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <h3 className="font-display text-xl font-extrabold leading-tight">
              <Link href={`/classes/${x.id}`} className="after:absolute after:inset-0 after:rounded-3xl hover:underline">
                {level ? `${level} ${x.name}` : x.name}
              </Link>
            </h3>
            <span className="text-sm text-slate-600">
              {year?.name}{sees ? ` · ${count(n, c.studentCountOne, c.studentCount)}` : ""}
            </span>
          </div>
          {!archived && sees && n > 0 ? <Pill tone={marked.has(x.id) ? "good" : "warn"}>{marked.has(x.id) ? t.dashboard.statusDone : t.dashboard.statusNotMarked}</Pill>
            : null}
        </div>
        {(edit || viewOnly || archived) && (
          <div className="relative z-10 flex flex-wrap items-center gap-2">
            {edit && n > 0 && (
              <Link href={`/classes/${x.id}/attendance`} className={`${PILL_PRIMARY} w-full sm:w-auto`}>
                <Icon name="attendance" className="size-5" />{t.dashboard.takeAttendance}
              </Link>
            )}
            {edit && <Link href={`/classes/${x.id}/grades`} className={`${PILL_OUTLINE} min-h-11 flex-1 text-sm sm:flex-none`}>{c.grades}</Link>}
            {viewOnly && <Pill tone="info">{c.accessView}</Pill>}
            {archived && <Pill>{c.archived}</Pill>}
          </div>
        )}
      </li>
    );
  };

  return (
    <main className="board mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-3xl font-black">{c.title}</h1>
          <p className="text-slate-600">{count(own.length, c.classCountOne, c.classCount)} · {count([...size.values()].reduce((s, v) => s + v, 0), c.studentCountOne, c.studentCount)}</p>
        </div>
        {isAdmin && <a href="#new-class" className={PILL_PRIMARY}><Icon name="plus" className="size-5" />{c.newClass}</a>}
      </header>
      {error && <Notice tone="bad" role="alert">{error === "duplicate" ? c.duplicate : c.error}</Notice>}
      {listCut && <Notice tone="warn" role="status">{c.listCut}</Notice>}
      {classes.length === 0 && <p className="rounded-3xl bg-white p-5 text-slate-600">{c.none}</p>}
      {!isAdmin && isTeacher && own.length === 0 && classes.length > 0 && (
        <p className="rounded-3xl bg-white p-5 text-slate-600" data-testid="no-own-classes">{c.noOwnClasses}</p>
      )}
      {own.length > 0 && (
        <section aria-labelledby="own-h" className="flex flex-col gap-3">
          <h2 id="own-h" className={isAdmin ? "sr-only" : "font-display text-xl font-extrabold"}>{isAdmin ? c.title : c.myClasses}</h2>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">{own.map(card)}</ul>
        </section>
      )}
      {others.length > 0 && (
        <section aria-labelledby="other-h" className="flex flex-col gap-3">
          <h2 id="other-h" className="font-display text-xl font-extrabold">{c.otherClasses}</h2>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">{others.map(card)}</ul>
        </section>
      )}
      {isAdmin && (
        <section id="new-class" aria-labelledby="new-class-h" className="flex scroll-mt-6 flex-col gap-3 rounded-3xl bg-white p-5 sm:p-6">
          <h2 id="new-class-h" className="font-display text-xl font-extrabold">{c.newClass}</h2>
          <form action={createClass} className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
            <label className="flex flex-col gap-1.5 text-sm font-bold">{c.year}
              <select name="academicYearId" required className={FIELD}>
                {(years ?? []).map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-bold">{c.level}
              <select name="gradeLevelId" required className={FIELD}>
                {(levels ?? []).map((l) => <option key={l.id} value={l.id}>{one(l.programs) ? `${one(l.programs)?.name}: ` : ""}{l.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-bold">{c.name}
              <input name="name" required maxLength={50} className={FIELD} />
            </label>
            <SubmitButton className={PILL_PRIMARY}>{c.add}</SubmitButton>
          </form>
        </section>
      )}
    </main>
  );
}
