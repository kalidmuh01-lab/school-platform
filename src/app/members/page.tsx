import { redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import type { Role } from "@/lib/access";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { disable, invite } from "./actions";

const PAGE_SIZE = 50;
const ERRORS = ["invalid_input", "forbidden", "already_member", "failed"] as const;
const DONE = ["invited", "disabled"] as const;

export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; done?: string; page?: string }>;
}) {
  const { supabase, tenant, roles } = await requireAccess();
  if (tenant.kind !== "school" || !roles.includes("school_admin")) redirect("/dashboard");
  const t = getDictionary(tenantLocale(tenant));
  const sp = await searchParams;
  const error = ERRORS.find((e) => e === sp.error);
  const done = DONE.find((d) => d === sp.done);
  const page = Math.max(0, Number.parseInt(sp.page ?? "0", 10) || 0);

  // Paged on the server; RLS limits rows to this admin's school.
  const { data: members } = await supabase
    .from("memberships")
    .select("id, user_id, role, status")
    .eq("school_id", tenant.schoolId)
    .order("created_at", { ascending: true })
    .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
  const ids = (members ?? []).map((m) => m.user_id);
  const { data: profiles } = ids.length
    ? await supabase.from("profiles").select("user_id, full_name").in("user_id", ids)
    : { data: [] as { user_id: string; full_name: string }[] };
  const nameOf = new Map((profiles ?? []).map((p) => [p.user_id, p.full_name]));

  return (
    <main className="mx-auto flex min-h-dvh max-w-4xl flex-col gap-6 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">{t.members.title}</h1>
      {error && <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{t.members.errors[error]}</p>}
      {done && <p role="status" className="rounded border border-green-300 bg-green-50 p-3 text-sm text-green-900">{t.members.done[done]}</p>}

      <form action={invite} className="flex flex-col gap-3 rounded border border-slate-300 p-4 sm:flex-row sm:items-end">
        <label className="flex flex-1 flex-col gap-1 text-sm font-medium">
          {t.members.email}
          <input name="email" type="email" required maxLength={320} className="rounded border border-slate-400 p-2 text-base" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t.members.role}
          <select name="role" className="rounded border border-slate-400 p-2 text-base">
            <option value="teacher">{t.roles.teacher}</option>
            <option value="parent">{t.roles.parent}</option>
          </select>
        </label>
        <button type="submit" className="rounded bg-slate-900 px-4 py-2 font-medium text-white">{t.members.invite}</button>
      </form>

      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-300">
            <th className="py-2">{t.members.name}</th>
            <th className="py-2">{t.members.role}</th>
            <th className="py-2">{t.members.status}</th>
            <th className="py-2"><span className="sr-only">{t.members.actions}</span></th>
          </tr>
        </thead>
        <tbody>
          {(members ?? []).map((m) => (
            <tr key={m.id} className="border-b border-slate-200">
              <td className="py-2">{nameOf.get(m.user_id) || "-"}</td>
              <td className="py-2">{t.roles[m.role as Role]}</td>
              <td className="py-2">{t.members.statuses[m.status as "invited" | "active" | "disabled"]}</td>
              <td className="py-2 text-right">
                {m.role !== "school_admin" && m.status !== "disabled" && (
                  <form action={disable}>
                    <input type="hidden" name="membershipId" value={m.id} />
                    <button type="submit" className="rounded border border-slate-400 px-2 py-1">{t.members.disable}</button>
                  </form>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
