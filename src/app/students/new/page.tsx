import { redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { createStudent } from "../actions";

const ERRORS = ["invalid_input", "duplicate", "forbidden"] as const;

export default async function NewStudentPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { tenant, roles } = await requireAccess();
  if (tenant.kind !== "school" || !roles.includes("school_admin")) redirect("/dashboard");
  const t = getDictionary(tenantLocale(tenant));
  const raw = (await searchParams).error;
  const error = ERRORS.find((e) => e === raw);
  const field = "rounded border border-slate-400 p-2 text-base";

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">{t.students.add}</h1>
      {error && <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{t.students.errors[error]}</p>}
      <form action={createStudent} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm font-medium">{t.students.admissionNumber}
          <input name="admission_number" required maxLength={32} className={field} /></label>
        <label className="flex flex-col gap-1 text-sm font-medium">{t.students.firstName}
          <input name="first_name" required maxLength={100} className={field} /></label>
        <label className="flex flex-col gap-1 text-sm font-medium">{t.students.lastName}
          <input name="last_name" required maxLength={100} className={field} /></label>
        <label className="flex flex-col gap-1 text-sm font-medium">{t.students.dateOfBirth}
          <input name="date_of_birth" type="date" className={field} /></label>
        <label className="flex flex-col gap-1 text-sm font-medium">{t.students.gender}
          <select name="gender" className={field} defaultValue="">
            <option value="">-</option>
            <option value="female">{t.students.genders.female}</option>
            <option value="male">{t.students.genders.male}</option>
          </select></label>
        <button type="submit" className="rounded bg-slate-900 p-2 font-medium text-white">{t.students.save}</button>
      </form>
    </main>
  );
}
