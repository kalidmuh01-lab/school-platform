import type { SupabaseClient } from "@supabase/supabase-js";

export type MemberLabel = { name: string; email: string };

/** Max memberships per member_contacts call (the database refuses more). */
const CHUNK = 200;

/** What a list or dropdown shows for a person: the name, else the invite email, else "-". */
export function memberLabel(m: MemberLabel | undefined): string {
  return m?.name.trim() || m?.email.trim() || "-";
}

/**
 * Name and email for each membership, read with the admin's own session.
 * Names come from profiles (RLS), emails from member_contacts, which only a school admin with
 * MFA may call, and only for memberships of that school. A refused lookup leaves the email empty.
 */
export async function loadMemberLabels(
  supabase: SupabaseClient, schoolId: string, memberships: { id: string; user_id: string }[],
  opts: { emails?: boolean } = {},
): Promise<Map<string, MemberLabel>> {
  const out = new Map<string, MemberLabel>();
  if (!memberships.length) return out;
  const userIds = [...new Set(memberships.map((m) => m.user_id))];
  const ids = [...new Set(memberships.map((m) => m.id))];
  const chunks: string[][] = [];
  if (opts.emails !== false) for (let i = 0; i < ids.length; i += CHUNK) chunks.push(ids.slice(i, i + CHUNK));

  const [{ data: profiles }, ...contacts] = await Promise.all([
    supabase.from("profiles").select("user_id, full_name").in("user_id", userIds),
    ...chunks.map((p_ids) => supabase.rpc("member_contacts", { p_school: schoolId, p_ids })),
  ]);
  const nameOf = new Map(((profiles ?? []) as { user_id: string; full_name: string }[]).map((p) => [p.user_id, p.full_name ?? ""]));
  const emailOf = new Map<string, string>();
  for (const c of contacts) {
    for (const row of ((c.error ? [] : c.data) ?? []) as { membership_id: string; email: string }[]) {
      emailOf.set(row.membership_id, row.email ?? "");
    }
  }
  for (const m of memberships) out.set(m.id, { name: nameOf.get(m.user_id) ?? "", email: emailOf.get(m.id) ?? "" });
  return out;
}
