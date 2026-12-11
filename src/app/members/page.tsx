import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Avatar, Pager, Pill, type PillTone } from "@/components/ListBits";
import { Panel } from "@/components/Panel";
import { getDictionary } from "@/i18n";
import type { Role } from "@/lib/access";
import { requireAccess } from "@/lib/session";
import { loadMemberLabels, memberLabel } from "@/lib/member-labels";
import { tenantLocale } from "@/lib/tenant";
import { disable, invite } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";

const PAGE_SIZE = 50;
const ERRORS = ["invalid_input", "forbidden", "already_member", "failed"] as const;
const DONE = ["invited", "disabled"] as const;
type Status = "invited" | "active" | "disabled";
const STATUS_TONE: Record<Status, PillTone> = { active: "good", invited: "todo", disabled: "muted" };

// Table semantics stay (rows, cells, headers) with explicit roles, so the phone layout can
// turn each row into a stacked card without losing them. Desktop: cream rows with rounded ends.
const CELL = "block border-0 p-0 sm:table-cell sm:bg-slate-50 sm:px-4 sm:py-3 sm:align-middle";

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
  const { data: members, count } = await supabase
    .from("memberships")
    .select("id, user_id, role, status", { count: "exact" })
    .eq("school_id", tenant.schoolId)
    .order("created_at", { ascending: true })
    .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
  // Name, else the invite email: invited people often have no name yet (UI-REVIEW-2 item 1).
  const labels = await loadMemberLabels(supabase, tenant.schoolId, members ?? []);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const m = t.members;
  const field = "rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 text-base font-normal focus:border-primary focus:bg-white";

  return (
    <main className="board mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="hero-title font-display text-3xl font-black sm:text-4xl">{m.title}</h1>
          <p className="text-slate-600">{m.count.replace("{n}", String(count ?? 0))}</p>
        </div>
        <Link href="#invite-form" className="bg-primary inline-flex min-h-11 items-center gap-2 font-bold text-white">
          <Icon name="plus" className="size-5" />{m.inviteAction}
        </Link>
      </header>

      {error && <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm font-semibold text-red-800">{m.errors[error]}</p>}
      {done && <p role="status" className="rounded-2xl bg-green-50 p-4 text-sm font-semibold text-green-900">{m.done[done]}</p>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
        <section className="flex min-w-0 flex-col gap-4 rounded-3xl bg-white p-4 sm:p-6">
          {(members ?? []).length === 0 ? <p className="rounded-2xl bg-slate-50 p-4 text-slate-600">{m.none}</p> : (
            <table role="table" className="block sm:table sm:border-separate sm:border-spacing-y-2">
              <thead role="rowgroup" className="sr-only sm:not-sr-only sm:table-header-group">
                <tr role="row">
                  <th role="columnheader" scope="col" className="border-0 px-4 py-0">{m.name}</th>
                  <th role="columnheader" scope="col" className="border-0 px-4 py-0">{m.role}</th>
                  <th role="columnheader" scope="col" className="border-0 px-4 py-0">{m.status}</th>
                  <th role="columnheader" scope="col" className="border-0 px-4 py-0"><span className="sr-only">{m.actions}</span></th>
                </tr>
              </thead>
              <tbody role="rowgroup" className="flex flex-col gap-2 sm:table-row-group">
                {(members ?? []).map((row) => {
                  const who = labels.get(row.id);
                  const name = who?.name.trim() ?? "";
                  const status = row.status as Status;
                  return (
                    <tr key={row.id} role="row" className="flex flex-wrap items-center gap-x-2 gap-y-2 rounded-2xl bg-slate-50 p-3 sm:table-row sm:bg-transparent sm:p-0">
                      <td role="cell" className={`${CELL} w-full sm:w-auto sm:rounded-l-2xl`}>
                        <span className="flex items-center gap-3">
                          <Avatar names={name.split(/\s+/).filter(Boolean).slice(0, 2)} />
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate font-bold text-slate-900">{memberLabel(who)}</span>
                            {name && who?.email && <span className="truncate text-sm text-slate-600">{who.email}</span>}
                          </span>
                        </span>
                      </td>
                      <td role="cell" className={CELL}><Pill tone="info">{t.roles[row.role as Role]}</Pill></td>
                      <td role="cell" className={CELL}><Pill tone={STATUS_TONE[status] ?? "muted"}>{m.statuses[status]}</Pill></td>
                      <td role="cell" className={`${CELL} ml-auto sm:rounded-r-2xl sm:text-right`}>
                        {row.role !== "school_admin" && row.status !== "disabled" && (
                          <form action={disable}>
                            <input type="hidden" name="membershipId" value={row.id} />
                            <SubmitButton className="min-h-11 rounded-full border-2 border-slate-200 bg-white px-4 text-sm font-bold text-slate-900 hover:border-red-300 hover:text-red-800">{m.disable}</SubmitButton>
                          </form>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <Pager page={page} pages={pages} href={(p) => `/members?page=${p}`} label={t.students.pages} previous={t.students.previous} next={t.students.next} />
        </section>

        <div id="invite-form" className="scroll-mt-6">
          <Panel title={m.inviteTitle}>
            <form action={invite} className="flex flex-col gap-4">
              <p className="text-sm text-slate-600">{m.inviteHint}</p>
              <label className="flex flex-col gap-1.5 text-sm font-bold">
                {m.name}
                <input name="fullName" type="text" required maxLength={100} autoComplete="off" className={field} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-bold">
                {m.email}
                <input name="email" type="email" required maxLength={320} className={field} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-bold">
                {m.role}
                <select name="role" className={field}>
                  <option value="teacher">{t.roles.teacher}</option>
                  <option value="parent">{t.roles.parent}</option>
                </select>
              </label>
              <SubmitButton className="bg-primary min-h-12 text-base font-bold text-white">{m.invite}</SubmitButton>
            </form>
          </Panel>
        </div>
      </div>
    </main>
  );
}
