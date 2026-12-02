import { notFound, redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { UUID } from "@/lib/validate";
import Link from "next/link";
import { cardsForStudent } from "@/lib/report-cards";
import { linkGuardian, unlinkGuardian } from "../actions";

export default async function StudentPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { supabase, tenant, roles } = await requireAccess();
  if (tenant.kind !== "school") redirect("/dashboard");
  const t = getDictionary(tenantLocale(tenant));
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  // Read with the user's session: another school's or another family's child is simply not found.
  const { data: s } = await supabase.from("students")
    .select("id, admission_number, first_name, last_name, date_of_birth, gender, status")
    .eq("id", id).eq("school_id", tenant.schoolId).maybeSingle();
  if (!s) notFound();
  await supabase.rpc("log_view", { p_table: "students", p_id: s.id });

  const cards = await cardsForStudent(supabase, tenant.schoolId, s.id);
  const isAdmin = roles.includes("school_admin");
  const hasError = (await searchParams).error === "forbidden";
  const { data: links } = isAdmin
    ? await supabase.from("student_guardians").select("id, relationship, parent_membership_id").eq("student_id", s.id)
    : { data: [] as { id: string; relationship: string; parent_membership_id: string }[] };
  const { data: parents } = isAdmin
    ? await supabase.from("memberships").select("id, user_id").eq("school_id", tenant.schoolId).eq("role", "parent").neq("status", "disabled").limit(200)
    : { data: [] as { id: string; user_id: string }[] };
  const userIds = (parents ?? []).map((p) => p.user_id);
  const { data: profiles } = userIds.length
    ? await supabase.from("profiles").select("user_id, full_name").in("user_id", userIds)
    : { data: [] as { user_id: string; full_name: string }[] };
  const nameByUser = new Map((profiles ?? []).map((p) => [p.user_id, p.full_name || "-"]));
  const nameByMembership = new Map((parents ?? []).map((p) => [p.id, nameByUser.get(p.user_id) ?? "-"]));

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-4 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">{s.first_name} {s.last_name}</h1>
      {hasError && <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{t.students.errors.forbidden}</p>}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="font-medium">{t.students.admissionNumber}</dt><dd>{s.admission_number}</dd>
        <dt className="font-medium">{t.students.dateOfBirth}</dt><dd>{s.date_of_birth ?? "-"}</dd>
        <dt className="font-medium">{t.students.gender}</dt><dd>{s.gender ? t.students.genders[s.gender as "female" | "male"] : "-"}</dd>
        <dt className="font-medium">{t.students.status}</dt><dd>{t.students.statuses[s.status as "active" | "graduated" | "left"]}</dd>
      </dl>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{t.reportCards.list}</h2>
        {cards.length ? (
          <ul className="flex flex-col gap-1 text-sm">
            {cards.map((c) => (
              <li key={c.id}>
                <Link href={`/report-cards/${c.id}`} className="underline">
                  {c.yearName} · {t.reportCards.term} {c.termNumber} · {t.reportCards.statuses[c.status]}
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-slate-600">{t.reportCards.none}</p>}
      </section>
      {isAdmin && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{t.students.guardians}</h2>
          <ul className="flex flex-col gap-2">
            {(links ?? []).map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 text-sm">
                <span>{nameByMembership.get(l.parent_membership_id) ?? "-"} ({t.students.relationships[l.relationship as "mother" | "father" | "guardian" | "other"]})</span>
                <form action={unlinkGuardian}>
                  <input type="hidden" name="studentId" value={s.id} />
                  <input type="hidden" name="linkId" value={l.id} />
                  <button type="submit" className="rounded border border-slate-400 px-2 py-1">{t.students.unlink}</button>
                </form>
              </li>
            ))}
          </ul>
          <form action={linkGuardian} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <input type="hidden" name="studentId" value={s.id} />
            <label className="flex flex-1 flex-col gap-1 text-sm font-medium">{t.roles.parent}
              <select name="membershipId" required className="rounded border border-slate-400 p-2 text-base">
                {(parents ?? []).map((p) => <option key={p.id} value={p.id}>{nameByUser.get(p.user_id) ?? "-"}</option>)}
              </select></label>
            <label className="flex flex-col gap-1 text-sm font-medium">{t.students.relationship}
              <select name="relationship" className="rounded border border-slate-400 p-2 text-base">
                {(["mother", "father", "guardian", "other"] as const).map((r) => <option key={r} value={r}>{t.students.relationships[r]}</option>)}
              </select></label>
            <button type="submit" className="rounded bg-slate-900 px-3 py-2 text-sm font-medium text-white">{t.students.link}</button>
          </form>
        </section>
      )}
    </main>
  );
}
