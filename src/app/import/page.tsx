import { notFound } from "next/navigation";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { ImportForm } from "./import-form";

export default async function ImportPage() {
  const { tenant, roles } = await requireAccess();
  if (tenant.kind !== "school" || !roles.includes("school_admin")) notFound();
  const locale = tenantLocale(tenant);
  const t = getDictionary(locale);
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-4 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">{t.import.title}</h1>
      <p className="text-sm text-slate-600">{t.import.intro}</p>
      <p className="text-sm">
        <a className="underline" href={`/templates/students-${locale}.xlsx`} download>{t.import.template}</a>
      </p>
      <ImportForm t={t.import} fieldNames={{
        admission_number: t.students.admissionNumber, first_name: t.students.firstName, last_name: t.students.lastName,
        date_of_birth: t.students.dateOfBirth, gender: t.students.gender,
      }} />
    </main>
  );
}
