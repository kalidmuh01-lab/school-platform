import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { ImportForm } from "./import-form";
import { StaffForm } from "./staff-form";

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tenant, roles } = await requireAccess();
  if (tenant.kind !== "school" || !roles.includes("school_admin")) notFound();
  const staff = (await searchParams).tab === "staff";
  const locale = tenantLocale(tenant);
  const t = getDictionary(locale);
  const tab = (on: boolean) => `inline-flex min-h-11 items-center rounded-full px-4 text-sm font-bold ${on ? "bg-primary text-white" : "border-2 border-slate-200 bg-white text-slate-900 hover:border-slate-300"}`;
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-4 p-4 sm:p-6">
      <nav aria-label={t.import.nav} className="flex gap-2">
        <Link href="/import" className={tab(!staff)} aria-current={staff ? undefined : "page"}>{t.import.tabStudents}</Link>
        <Link href="/import?tab=staff" className={tab(staff)} aria-current={staff ? "page" : undefined}>{t.import.tabStaff}</Link>
      </nav>
      <h1 className="font-display text-3xl font-black">{staff ? t.import.staffTitle : t.import.title}</h1>
      <p className="text-sm text-slate-600">{staff ? t.import.staffIntro : t.import.intro}</p>
      <p className="text-sm">
        <a className="inline-flex min-h-11 items-center underline" href={`/templates/${staff ? "staff" : "students"}-en.xlsx`} download>
          {staff ? t.import.staffTemplate : t.import.template}
        </a>
      </p>
      {staff ? <StaffForm key="staff" t={t.import} /> : (
        <ImportForm key="students" t={t.import} fieldNames={{
          admission_number: t.students.admissionNumber, first_name: t.students.firstName, last_name: t.students.lastName,
          date_of_birth: t.students.dateOfBirth, gender: t.students.gender,
        }} />
      )}
    </main>
  );
}
