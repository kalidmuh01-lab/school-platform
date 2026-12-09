import Link from "next/link";
import { redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { createStudent } from "../actions";
import { SubmitButton } from "@/components/SubmitButton";

const ERRORS = ["invalid_input", "duplicate", "forbidden"] as const;

export default async function NewStudentPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { tenant, roles } = await requireAccess();
  if (tenant.kind !== "school" || !roles.includes("school_admin")) redirect("/dashboard");
  const t = getDictionary(tenantLocale(tenant));
  const raw = (await searchParams).error;
  const error = ERRORS.find((e) => e === raw);
  const field = "min-h-12 rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 text-base font-normal focus:border-primary focus:bg-white";
  const label = "flex flex-col gap-1.5 text-sm font-bold";

  return (
    <main className="board mx-auto flex max-w-2xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
      <header className="flex flex-col gap-1">
        <Link href="/students" className="self-start text-sm font-bold text-primary-dark hover:underline"><span aria-hidden>‹ </span>{t.students.title}</Link>
        <h1 className="hero-title font-display text-3xl font-black sm:text-4xl">{t.students.add}</h1>
      </header>
      {error && <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm font-semibold text-red-800">{t.students.errors[error]}</p>}
      <form action={createStudent} className="grid grid-cols-1 gap-4 rounded-3xl bg-white p-5 sm:grid-cols-2 sm:p-8">
        <label className={`${label} sm:col-span-2`}>{t.students.admissionNumber}
          <input name="admission_number" required maxLength={32} className={field} /></label>
        <label className={label}>{t.students.firstName}
          <input name="first_name" required maxLength={100} className={field} /></label>
        <label className={label}>{t.students.lastName}
          <input name="last_name" required maxLength={100} className={field} /></label>
        <label className={label}>{t.students.dateOfBirth}
          <input name="date_of_birth" type="date" className={field} /></label>
        <label className={label}>{t.students.gender}
          <select name="gender" className={field} defaultValue="">
            <option value="">-</option>
            <option value="female">{t.students.genders.female}</option>
            <option value="male">{t.students.genders.male}</option>
          </select></label>
        <SubmitButton className="bg-primary mt-2 min-h-12 text-base font-bold text-white sm:col-span-2 sm:justify-self-start sm:px-10">{t.students.save}</SubmitButton>
      </form>
    </main>
  );
}
