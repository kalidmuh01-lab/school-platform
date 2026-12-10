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
import { BackLink } from "@/components/BackLink";
import { SubmitButton } from "@/components/SubmitButton";
import { DateField } from "@/components/DateField";
import { Notice, Pill, type PillTone } from "@/components/Teaching";
import { canEdit, myAssignments } from "@/lib/class-access";

const STATUSES = ["present", "absent", "late", "excused"] as const;

export default async function AttendancePage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ date?: string; error?: string; saved?: string }>;
}) {
  const { supabase, tenant, roles, userId } = await requireAccess();
  if (tenant.kind !== "school") redirect("/dashboard");
  const t = getDictionary(tenantLocale(tenant));
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : new Date().toISOString().slice(0, 10);
  const { data: cls } = await supabase.from("classes").select("id, name, academic_years(status), grade_levels(name)").eq("school_id", tenant.schoolId).eq("id", id).maybeSingle();
  if (!cls) notFound();
  // Display only, as on the grades page: show the form only to those who may save. RLS still decides the write.
  const archived = one(cls.academic_years)?.status !== "active";
  const mine = roles.includes("teacher") ? await myAssignments(supabase, tenant.schoolId, userId, [id]) : [];
  const edit = !archived && (roles.includes("school_admin") || canEdit(mine, id));
  // Load test (step 6): school_id first, so the (school_id, class_id, date) index is used directly.
  // R4: read every row in .range() pages; if the cap is hit the page says so.
  const [{ rows: enrolled, cut: cutA }, { rows: records, cut: cutB }] = await Promise.all([
    fetchAll((from, to) => supabase.from("enrollments").select("student_id, students(id, first_name, last_name)").eq("school_id", tenant.schoolId).eq("class_id", id).order("student_id").range(from, to)),
    fetchAll((from, to) => supabase.from("attendance_records").select("student_id, status").eq("school_id", tenant.schoolId).eq("class_id", id).eq("date", day).order("student_id").range(from, to)),
  ]);
  const cut = cutA || cutB;
  // Nothing stored for this day yet: the form below only shows defaults, so say so plainly.
  const saved = records.length > 0;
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
  const chip: Record<(typeof STATUSES)[number], PillTone> = { present: "good", absent: "bad", late: "warn", excused: "plain" };
  const dateLabel = new Intl.DateTimeFormat(tenantLocale(tenant) === "so" ? "so-KE" : "en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4 sm:p-6">
      <header className="flex flex-col gap-3">
        <BackLink href={`/classes/${id}`}>{t.classes.back}</BackLink>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-3xl font-black">{classLabel(cls.name, cls.grade_levels)}</h1>
            <p className="flex flex-wrap items-center gap-2 text-slate-600">
              <span>{t.classes.attendance} · {dateLabel}</span>
              {saved && <Pill tone="good" testId="attendance-saved">{t.classes.attendanceSaved}</Pill>}
              {archived ? <Pill>{t.classes.archived}</Pill> : !edit && <Pill tone="info">{t.classes.accessView}</Pill>}
            </p>
          </div>
          {edit && students.length > 0 && <AllPresentButton label={t.classes.allPresent} formId="attendance-form" />}
        </div>
      </header>
      {sp.error && <Notice tone="bad" role="alert">{t.classes.error}</Notice>}
      {cut && <Notice tone="warn" role="status">{t.classes.listCut}</Notice>}
      {sp.saved && <Notice tone="good" role="status">{t.classes.saved}</Notice>}
      <form className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm font-semibold">{t.classes.date}
          <DateField name="date" defaultValue={day} clearable={false} words={t.dates} className="min-w-44" />
        </label>
        <SubmitButton className="min-h-11 rounded-full border-2 border-slate-200 bg-white px-4 text-sm font-bold hover:border-slate-300">{t.classes.show}</SubmitButton>
      </form>
      {!saved && students.length > 0 && <Notice tone="warn">{edit ? t.classes.attendanceNotSaved : t.classes.attendanceNone}</Notice>}
      {students.length === 0 ? <p className="text-slate-600">{t.classes.noStudents}</p> : !edit ? (
        <ul className="flex flex-col gap-2">
          {students.map((s) => {
            const v: unknown = current.get(s.id);
            const st = STATUSES.find((x) => x === v);
            return (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-3xl bg-slate-50 p-3 pl-4">
                <span className="font-bold">{s.first_name} {s.last_name}</span>
                {st ? <Pill tone={chip[st]}>{t.classes.statuses[st]}</Pill> : <Pill>{t.dashboard.statusNotMarked}</Pill>}
              </li>
            );
          })}
        </ul>
      ) : (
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
