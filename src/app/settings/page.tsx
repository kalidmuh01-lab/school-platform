import Link from "next/link";
import { redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { addGradeLevel, addGradingLevel, addProgram, addScale, addSubject, addTerm, addYear, applyTemplate, removeSetting } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";
import { PILL_PRIMARY_SM } from "@/components/Teaching";

const box = "flex flex-col gap-3 rounded border border-slate-300 p-3";
const input = "rounded border border-slate-400 p-2 text-base";
const btn = PILL_PRIMARY_SM;
const row = "flex items-center justify-between gap-3 py-2";

function Remove({ table, id, section, label }: { table: string; id: string; section: string; label: string }) {
  return (
    <form action={removeSetting}>
      <input type="hidden" name="table" value={table} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="section" value={section} />
      <SubmitButton className="-mx-2 inline-flex min-h-11 items-center rounded-full px-2 text-sm font-bold text-red-700 underline hover:bg-red-50">{label}</SubmitButton>
    </form>
  );
}

function ProgramSelect({ programs, label, wholeSchool, required = false }: {
  programs: { id: string; name: string }[]; label: string; wholeSchool: string; required?: boolean;
}) {
  return (
    <label className="flex flex-col text-sm">{label}
      <select name="programId" required={required} className={input}>
        {!required && <option value="">{wholeSchool}</option>}
        {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </label>
  );
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { supabase, tenant, roles } = await requireAccess();
  if (tenant.kind !== "school" || !roles.includes("school_admin")) redirect("/dashboard");
  const t = getDictionary(tenantLocale(tenant));
  const s = t.settings;
  const sp = await searchParams;
  const sid = tenant.schoolId;

  const [{ data: programs }, { data: levels }, { data: subjects }, { data: years }, { data: terms }, { data: scales }, { data: glevels }] = await Promise.all([
    supabase.from("programs").select("id, name").eq("school_id", sid).order("sort_order").order("name"),
    supabase.from("grade_levels").select("id, name, sort_order, program_id").eq("school_id", sid).order("sort_order"),
    supabase.from("subjects").select("id, name, code, program_id").eq("school_id", sid).order("name"),
    supabase.from("academic_years").select("id, name, starts_on, ends_on, status").eq("school_id", sid).order("starts_on", { ascending: false }).limit(10),
    supabase.from("terms").select("id, number, starts_on, ends_on, academic_year_id").eq("school_id", sid).order("number"),
    supabase.from("grading_scales").select("id, name, program_id, is_default").eq("school_id", sid).order("name"),
    supabase.from("grading_levels").select("id, scale_id, code, label_en, sort_order, min_score").eq("school_id", sid).order("sort_order"),
  ]);
  const progName = new Map((programs ?? []).map((p) => [p.id, p.name]));
  const pn = (id: string | null) => (id ? progName.get(id) ?? "-" : s.wholeSchool);
  const activeYears = (years ?? []).filter((y) => y.status === "active");

  return (
    <main className="mx-auto flex min-h-dvh max-w-4xl flex-col gap-5 p-4 sm:p-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{s.title}</h1>
        <Link href="/dashboard" className="text-sm underline">{t.classes.home}</Link>
      </header>
      <p className="text-sm text-slate-600">{s.intro}</p>
      {sp.error && <p role="alert" className="rounded bg-red-50 p-2 text-red-800">{s.errors[sp.error as keyof typeof s.errors] ?? s.errors.forbidden}</p>}
      {sp.ok && <p role="status" className="rounded bg-green-50 p-2 text-green-800">{t.classes.saved}</p>}

      <section id="templates" className={box}>
        <h2 className="text-lg font-semibold">{s.templates}</h2>
        <p className="text-sm text-slate-600">{s.templatesHelp}</p>
        <form action={applyTemplate} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <label className="flex flex-col text-sm">{s.template}
            <select name="template" required className={input}>
              <option value="kenya_cbc">{s.templateKenya}</option>
              <option value="madrasa">{s.templateMadrasa}</option>
            </select>
          </label>
          <label className="flex flex-1 flex-col text-sm">{s.program}<input name="name" required maxLength={50} placeholder="School" className={input} /></label>
          <SubmitButton className={btn}>{s.applyTemplate}</SubmitButton>
        </form>
      </section>

      <section id="programs" className={box}>
        <h2 className="text-lg font-semibold">1. {s.programs}</h2>
        <p className="text-sm text-slate-600">{s.programsHelp}</p>
        <ul className="divide-y divide-slate-200">
          {(programs ?? []).map((p) => <li key={p.id} className={row}><span>{p.name}</span><Remove table="programs" id={p.id} section="programs" label={s.remove} /></li>)}
        </ul>
        <form action={addProgram} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <label className="flex flex-1 flex-col text-sm">{s.name}<input name="name" required maxLength={50} placeholder="Madrasa" className={input} /></label>
          <SubmitButton className={btn}>{t.classes.add}</SubmitButton>
        </form>
      </section>

      <section id="terms" className={box}>
        <h2 className="text-lg font-semibold">2. {s.yearsTerms}</h2>
        <ul className="divide-y divide-slate-200">
          {(years ?? []).map((y) => (
            <li key={y.id} className="py-2">
              <span className="font-medium">{y.name}</span> <span className="text-sm text-slate-600">{y.starts_on} - {y.ends_on} · {y.status}</span>
              <ul className="ml-4 text-sm">
                {(terms ?? []).filter((x) => x.academic_year_id === y.id).map((x) => <li key={x.id}>{t.reportCards.term} {x.number}: {x.starts_on} - {x.ends_on}</li>)}
              </ul>
            </li>
          ))}
        </ul>
        <form action={addYear} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <label className="flex flex-col text-sm">{s.yearName}<input name="name" required maxLength={50} placeholder="2027" className={input} /></label>
          <label className="flex flex-col text-sm">{s.start}<input type="date" name="starts_on" required className={input} /></label>
          <label className="flex flex-col text-sm">{s.end}<input type="date" name="ends_on" required className={input} /></label>
          <SubmitButton className={btn}>{s.addYear}</SubmitButton>
        </form>
        {activeYears.length > 0 && (
          <form action={addTerm} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <label className="flex flex-col text-sm">{s.year}
              <select name="academicYearId" required className={input}>{activeYears.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}</select>
            </label>
            <label className="flex flex-col text-sm">{t.reportCards.term}<input type="number" name="number" min={1} max={6} required className={`${input} w-20`} /></label>
            <label className="flex flex-col text-sm">{s.start}<input type="date" name="starts_on" required className={input} /></label>
            <label className="flex flex-col text-sm">{s.end}<input type="date" name="ends_on" required className={input} /></label>
            <SubmitButton className={btn}>{s.addTerm}</SubmitButton>
          </form>
        )}
      </section>

      <section id="levels" className={box}>
        <h2 className="text-lg font-semibold">3. {s.levels}</h2>
        <ul className="divide-y divide-slate-200">
          {(levels ?? []).map((l) => <li key={l.id} className={row}><span>{l.name} <span className="text-sm text-slate-600">· {pn(l.program_id)} · #{l.sort_order}</span></span><Remove table="grade_levels" id={l.id} section="levels" label={s.remove} /></li>)}
        </ul>
        <form action={addGradeLevel} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <ProgramSelect programs={programs ?? []} label={s.program} wholeSchool={s.wholeSchool} />
          <label className="flex flex-1 flex-col text-sm">{s.name}<input name="name" required maxLength={50} placeholder="Level 1" className={input} /></label>
          <label className="flex flex-col text-sm">{s.order}<input type="number" name="sort_order" min={0} max={100} required className={`${input} w-20`} /></label>
          <SubmitButton className={btn}>{t.classes.add}</SubmitButton>
        </form>
      </section>

      <section id="subjects" className={box}>
        <h2 className="text-lg font-semibold">4. {s.subjects}</h2>
        <ul className="divide-y divide-slate-200">
          {(subjects ?? []).map((x) => <li key={x.id} className={row}><span>{x.name} <span className="text-sm text-slate-600">· {x.code} · {pn(x.program_id)}</span></span><Remove table="subjects" id={x.id} section="subjects" label={s.remove} /></li>)}
        </ul>
        <form action={addSubject} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <ProgramSelect programs={programs ?? []} label={s.program} wholeSchool={s.wholeSchool} />
          <label className="flex flex-1 flex-col text-sm">{s.name}<input name="name" required maxLength={100} placeholder="Quran" className={input} /></label>
          <label className="flex flex-col text-sm">{s.code}<input name="code" required maxLength={16} placeholder="QRN" className={`${input} w-24`} /></label>
          <SubmitButton className={btn}>{t.classes.add}</SubmitButton>
        </form>
      </section>

      <section id="grading" className={box}>
        <h2 className="text-lg font-semibold">5. {s.grading}</h2>
        <p className="text-sm text-slate-600">{s.gradingHelp}</p>
        {(scales ?? []).map((sc) => (
          <div key={sc.id} className="rounded border border-slate-200 p-2">
            <p className="font-medium">{sc.name} <span className="text-sm font-normal text-slate-600">· {sc.is_default ? s.defaultScale : pn(sc.program_id)}</span></p>
            <ul className="divide-y divide-slate-200 text-sm">
              {(glevels ?? []).filter((g) => g.scale_id === sc.id).map((g) => (
                <li key={g.id} className={row}><span>{g.code} {g.label_en}{g.min_score !== null ? ` · ≥ ${g.min_score}%` : ""}</span><Remove table="grading_levels" id={g.id} section="grading" label={s.remove} /></li>
              ))}
            </ul>
            <form action={addGradingLevel} className="mt-2 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
              <input type="hidden" name="scaleId" value={sc.id} />
              <label className="flex flex-col text-sm">{s.code}<input name="code" required maxLength={8} placeholder="A" className={`${input} w-20`} /></label>
              <label className="flex flex-1 flex-col text-sm">{s.label}<input name="label" required maxLength={100} placeholder="Excellent" className={input} /></label>
              <label className="flex flex-col text-sm">{s.minScore}<input type="number" name="min_score" min={0} max={100} step="0.5" className={`${input} w-24`} /></label>
              <label className="flex flex-col text-sm">{s.order}<input type="number" name="sort_order" min={0} max={50} required className={`${input} w-20`} /></label>
              <SubmitButton className={btn}>{t.classes.add}</SubmitButton>
            </form>
          </div>
        ))}
        {(programs ?? []).length > 0 && (
          <form action={addScale} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <ProgramSelect programs={programs ?? []} label={s.program} wholeSchool={s.wholeSchool} required />
            <label className="flex flex-1 flex-col text-sm">{s.scaleName}<input name="name" required maxLength={100} placeholder="Madrasa scale" className={input} /></label>
            <SubmitButton className={btn}>{s.addScale}</SubmitButton>
          </form>
        )}
      </section>
    </main>
  );
}
