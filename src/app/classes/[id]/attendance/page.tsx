import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { one } from "@/lib/rel";
import { tenantLocale } from "@/lib/tenant";
import { UUID } from "@/lib/validate";
import { fetchAll } from "@/lib/paging";
import { saveAttendance } from "../../actions";

const STATUSES = ["present", "absent", "late", "excused"] as const;

export default async function AttendancePage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ date?: string; error?: string; saved?: string }>;
}) {
  const { supabase, tenant } = await requireAccess();
  if (tenant.kind !== "school") redirect("/dashboard");
  const t = getDictionary(tenantLocale(tenant));
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : new Date().toISOString().slice(0, 10);
  const { data: cls } = await supabase.from("classes").select("id, name").eq("school_id", tenant.schoolId).eq("id", id).maybeSingle();
  if (!cls) notFound();
  // Load test (step 6): school_id first, so the (school_id, class_id, date) index is used directly.
  // R4: read every row in .range() pages; if the cap is hit the page says so.
  const [{ rows: enrolled, cut: cutA }, { rows: records, cut: cutB }] = await Promise.all([
    fetchAll((from, to) => supabase.from("enrollments").select("student_id, students(id, first_name, last_name)").eq("school_id", tenant.schoolId).eq("class_id", id).order("student_id").range(from, to)),
    fetchAll((from, to) => supabase.from("attendance_records").select("student_id, status").eq("school_id", tenant.schoolId).eq("class_id", id).eq("date", day).order("student_id").range(from, to)),
  ]);
  const cut = cutA || cutB;
  const current = new Map(records.map((r) => [r.student_id, r.status]));
  const students = enrolled.flatMap((e) => { const s = one(e.students); return s ? [s] : []; })
    .sort((a, b) => a.last_name.localeCompare(b.last_name));

  return (
    <main className="mx-auto flex min-h-dvh max-w-4xl flex-col gap-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t.classes.attendance} · {cls.name}</h1>
        <Link href={`/classes/${id}`} className="text-sm underline">{t.classes.back}</Link>
      </header>
      {sp.error && <p role="alert" className="rounded bg-red-50 p-2 text-red-800">{t.classes.error}</p>}
      {cut && <p role="status" className="rounded bg-amber-50 p-2 text-amber-900">{t.classes.listCut}</p>}
      {sp.saved && <p role="status" className="rounded bg-green-50 p-2 text-green-800">{t.classes.saved}</p>}
      <form className="flex items-end gap-2">
        <label className="flex flex-col text-sm">{t.classes.date}
          <input type="date" name="date" defaultValue={day} className="rounded border border-slate-400 p-2" />
        </label>
        <button type="submit" className="rounded border border-slate-400 px-3 py-2 text-sm">{t.classes.show}</button>
      </form>
      {students.length === 0 ? <p className="text-slate-600">{t.classes.noStudents}</p> : (
        <form action={saveAttendance} className="flex flex-col gap-2">
          <input type="hidden" name="classId" value={id} />
          <input type="hidden" name="date" value={day} />
          {students.map((s) => (
            <fieldset key={s.id} className="flex flex-col gap-1 rounded border border-slate-300 p-2 sm:flex-row sm:items-center sm:justify-between">
              <legend className="sr-only">{s.last_name}, {s.first_name}</legend>
              <span aria-hidden>{s.last_name}, {s.first_name}</span>
              <span className="flex flex-wrap gap-3">
                {STATUSES.map((st) => (
                  <label key={st} className="flex items-center gap-1 text-sm">
                    <input type="radio" name={`s_${s.id}`} value={st} defaultChecked={(current.get(s.id) ?? "present") === st} />
                    {t.classes.statuses[st]}
                  </label>
                ))}
              </span>
            </fieldset>
          ))}
          <button type="submit" className="self-start rounded bg-slate-900 px-3 py-2 text-sm font-medium text-white">{t.classes.save}</button>
        </form>
      )}
    </main>
  );
}
