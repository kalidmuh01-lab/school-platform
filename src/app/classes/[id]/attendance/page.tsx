import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { classLabel } from "@/lib/class-label";
import { one } from "@/lib/rel";
import { tenantLocale } from "@/lib/tenant";
import { UUID } from "@/lib/validate";
import { fetchAll } from "@/lib/paging";
import { AllPresentButton } from "./all-present";
import { AttendanceForm } from "./attendance-form";
import { SubmitButton } from "@/components/SubmitButton";

const STATUSES = ["present", "absent", "late", "excused"] as const;

export default async function AttendancePage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ date?: string; error?: string; saved?: string }>;
}) {
  const { supabase, tenant, userId } = await requireAccess();
  if (tenant.kind !== "school") redirect("/dashboard");
  const t = getDictionary(tenantLocale(tenant));
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : new Date().toISOString().slice(0, 10);
  const { data: cls } = await supabase.from("classes").select("id, name, grade_levels(name)").eq("school_id", tenant.schoolId).eq("id", id).maybeSingle();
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

  // Status colours by meaning (brand "Hav & sand"): green present, sand late, clay absent, grey excused.
  const tone: Record<(typeof STATUSES)[number], string> = {
    present: "peer-checked:border-green-800 peer-checked:bg-green-50 peer-checked:text-green-800",
    absent: "peer-checked:border-red-700 peer-checked:bg-red-50 peer-checked:text-red-700",
    late: "peer-checked:border-amber-900 peer-checked:bg-amber-50 peer-checked:text-amber-900",
    excused: "peer-checked:border-slate-700 peer-checked:bg-slate-100 peer-checked:text-slate-800",
  };
  const dateLabel = new Intl.DateTimeFormat(tenantLocale(tenant) === "so" ? "so-KE" : "en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4 sm:p-6">
      <header className="flex flex-col gap-3">
        <Link href={`/classes/${id}`} className="self-start text-sm font-bold text-primary-dark hover:underline">‹ {t.classes.back}</Link>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-3xl font-black">{classLabel(cls.name, cls.grade_levels)}</h1>
            <p className="text-slate-600">{t.classes.attendance} · {dateLabel}</p>
          </div>
          {students.length > 0 && <AllPresentButton label={t.classes.allPresent} formId="attendance-form" />}
        </div>
      </header>
      {sp.error && <p role="alert" className="rounded-2xl bg-red-50 p-3 text-red-800">{t.classes.error}</p>}
      {cut && <p role="status" className="rounded-2xl bg-amber-50 p-3 text-amber-900">{t.classes.listCut}</p>}
      {sp.saved && <p role="status" className="rounded-2xl bg-green-50 p-3 font-semibold text-green-800">{t.classes.saved}</p>}
      <form className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm font-semibold">{t.classes.date}
          <input type="date" name="date" defaultValue={day} className="border-2 border-slate-200 px-3 font-normal" />
        </label>
        <SubmitButton className="min-h-11 rounded-full border-2 border-slate-200 bg-white px-4 text-sm font-bold hover:border-slate-300">{t.classes.show}</SubmitButton>
      </form>
      {students.length === 0 ? <p className="text-slate-600">{t.classes.noStudents}</p> : (
        <AttendanceForm id="attendance-form" classId={id} day={day} userId={userId} texts={{
          offlineSaved: t.classes.offlineSaved, offlineWaiting: t.classes.offlineWaiting,
          offlineSent: t.classes.offlineSent, sending: t.classes.sending, error: t.classes.error,
        }}>
          {students.map((s) => (
            <fieldset key={s.id} className="flex flex-col gap-2 rounded-3xl bg-slate-50 p-3 pl-4 sm:flex-row sm:items-center sm:justify-between">
              <legend className="sr-only">{s.last_name}, {s.first_name}</legend>
              <span aria-hidden className="font-bold">{s.first_name} {s.last_name}</span>
              <span className="flex flex-wrap gap-1.5">
                {STATUSES.map((st) => (
                  <label key={st} className="cursor-pointer">
                    <input type="radio" name={`s_${s.id}`} value={st} defaultChecked={(current.get(s.id) ?? "present") === st} className="peer sr-only" />
                    <span className={`inline-flex min-h-11 items-center rounded-full border-2 border-slate-200 bg-white px-3.5 text-sm font-bold text-slate-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary ${tone[st]}`}>
                      {t.classes.statuses[st]}
                    </span>
                  </label>
                ))}
              </span>
            </fieldset>
          ))}
          <div className="sticky bottom-24 z-10 mt-2 flex justify-end lg:bottom-4">
            <button type="submit" className="bg-primary min-h-12 w-full font-bold text-white shadow-sm sm:w-auto">{t.classes.saveAttendance}</button>
          </div>
        </AttendanceForm>
      )}
    </main>
  );
}
