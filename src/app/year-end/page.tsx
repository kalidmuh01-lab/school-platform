import { redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { parseYearEnd } from "@/lib/year-end";
import { closeYear } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";
import { DateField } from "@/components/DateField";
import { FIELD, PILL_DANGER_SM, PILL_OUTLINE_SM } from "@/components/Teaching";

const ERRORS = ["invalid_input", "no_active_year", "duplicate", "failed"] as const;
type Preview = { promote: number; graduate: number; classes: number };

export default async function YearEndPage({ searchParams }: {
  searchParams: Promise<{ name?: string; startsOn?: string; endsOn?: string; error?: string; done?: string }>;
}) {
  const { supabase, tenant, roles } = await requireAccess();
  if (tenant.kind !== "school" || !roles.includes("school_admin")) redirect("/dashboard");
  const dict = getDictionary(tenantLocale(tenant));
  const t = dict.yearEnd;
  const dates = dict.dates;
  const sp = await searchParams;
  const error = ERRORS.find((e) => e === sp.error);
  const { data: year } = await supabase.from("academic_years").select("id, name")
    .eq("school_id", tenant.schoolId).eq("status", "active").maybeSingle();

  // Step 1 (GET form): preview only, nothing changes.
  const input = parseYearEnd((k) => sp[k as keyof typeof sp]);
  let preview: Preview | null = null;
  if (input && year) {
    const { data } = await supabase.rpc("promote_year", {
      p_from_year: year.id, p_new_name: input.name, p_starts_on: input.startsOn, p_ends_on: input.endsOn, p_apply: false,
    });
    preview = (data as Preview | null) ?? null;
  }
  const field = `${FIELD} min-h-11`;

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-4 p-4 sm:p-6">
      <h1 className="font-display text-3xl font-black">{t.title}</h1>
      {sp.done && <p role="status" className="rounded-2xl bg-green-50 p-3 text-sm text-green-900">{t.done}</p>}
      {error && <p role="alert" className="rounded-2xl bg-red-50 p-3 text-sm text-red-800">{t.errors[error]}</p>}
      {year ? <p>{t.current}: <strong>{year.name}</strong></p> : <p>{t.errors.no_active_year}</p>}
      {year && (
        <form method="get" className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-bold">{t.newName}
            <input name="name" required maxLength={50} defaultValue={sp.name ?? ""} className={field} /></label>
          <label className="flex flex-col gap-1.5 text-sm font-bold">{t.startsOn}
            <DateField name="startsOn" required defaultValue={sp.startsOn ?? ""} words={dates} /></label>
          <label className="flex flex-col gap-1.5 text-sm font-bold">{t.endsOn}
            <DateField name="endsOn" required defaultValue={sp.endsOn ?? ""} words={dates} /></label>
          <SubmitButton className={`${PILL_OUTLINE_SM} self-start`}>{t.preview}</SubmitButton>
        </form>
      )}
      {input && preview && (
        <section className="flex flex-col gap-3 rounded border border-slate-300 p-4" aria-labelledby="preview-title">
          <h2 id="preview-title" className="text-lg font-semibold">{t.previewTitle}</h2>
          <ul className="text-sm" data-testid="preview">
            <li>{t.promote}: {preview.promote}</li>
            <li>{t.graduate}: {preview.graduate}</li>
            <li>{t.classes}: {preview.classes}</li>
          </ul>
          <p className="text-sm text-slate-700">{t.warning}</p>
          <form action={closeYear}>
            <input type="hidden" name="name" value={input.name} />
            <input type="hidden" name="startsOn" value={input.startsOn} />
            <input type="hidden" name="endsOn" value={input.endsOn} />
            <SubmitButton className={PILL_DANGER_SM}>{t.confirm}</SubmitButton>
          </form>
        </section>
      )}
    </main>
  );
}
