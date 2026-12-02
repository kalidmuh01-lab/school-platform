import Link from "next/link";
import { redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { one } from "@/lib/rel";
import { tenantLocale } from "@/lib/tenant";
import { cutList } from "@/lib/paging";
import { createClass } from "./actions";

const CLASS_LIMIT = 200;

export default async function ClassesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { supabase, tenant, roles } = await requireAccess();
  if (tenant.kind !== "school") redirect("/dashboard");
  const t = getDictionary(tenantLocale(tenant));
  const { error } = await searchParams;
  const isAdmin = roles.includes("school_admin");

  // RLS: admins see every class, teachers only their own, parents none.
  // R4: fixed limit, but one probe row more so the page can say the list is cut.
  const { data: classRows } = await supabase.from("classes")
    .select("id, name, academic_years(name, status), grade_levels(name)")
    .eq("school_id", tenant.schoolId).order("name").limit(CLASS_LIMIT + 1);
  const { rows: classes, cut } = cutList(classRows, CLASS_LIMIT);
  const [{ data: years }, { data: levels }] = isAdmin
    ? await Promise.all([
        supabase.from("academic_years").select("id, name").eq("school_id", tenant.schoolId).eq("status", "active").order("starts_on", { ascending: false }),
        supabase.from("grade_levels").select("id, name, programs(name)").eq("school_id", tenant.schoolId).order("sort_order"),
      ])
    : [{ data: [] }, { data: [] }];

  return (
    <main className="mx-auto flex min-h-dvh max-w-4xl flex-col gap-4 p-4 sm:p-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t.classes.title}</h1>
        <Link href="/dashboard" className="text-sm underline">{t.classes.home}</Link>
      </header>
      {error && <p role="alert" className="rounded bg-red-50 p-2 text-red-800">{error === "duplicate" ? t.classes.duplicate : t.classes.error}</p>}
      {cut && <p role="status" className="rounded bg-amber-50 p-2 text-amber-900">{t.classes.listCut}</p>}
      {classes.length > 0 ? (
        <ul className="divide-y divide-slate-200 rounded border border-slate-300">
          {classes.map((c) => (
            <li key={c.id}>
              <Link href={`/classes/${c.id}`} className="flex justify-between gap-3 p-3 hover:bg-slate-50">
                <span>{c.name}</span>
                <span className="text-sm text-slate-600">{one(c.grade_levels)?.name} · {one(c.academic_years)?.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="text-slate-600">{t.classes.none}</p>}
      {isAdmin && (
        <form action={createClass} className="flex flex-col gap-2 rounded border border-slate-300 p-3 sm:flex-row sm:items-end">
          <label className="flex flex-col text-sm">{t.classes.year}
            <select name="academicYearId" required className="rounded border border-slate-400 p-2">
              {(years ?? []).map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col text-sm">{t.classes.level}
            <select name="gradeLevelId" required className="rounded border border-slate-400 p-2">
              {(levels ?? []).map((l) => <option key={l.id} value={l.id}>{one(l.programs) ? `${one(l.programs)?.name}: ` : ""}{l.name}</option>)}
            </select>
          </label>
          <label className="flex flex-1 flex-col text-sm">{t.classes.name}
            <input name="name" required maxLength={50} className="rounded border border-slate-400 p-2 text-base" />
          </label>
          <button type="submit" className="rounded bg-slate-900 px-3 py-2 text-sm font-medium text-white">{t.classes.add}</button>
        </form>
      )}
    </main>
  );
}
