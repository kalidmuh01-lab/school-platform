import type { SupabaseClient } from "@supabase/supabase-js";
import type { InviteResult, InviteRole } from "@/server/privileged/invite";
import { MAX_INVITES, type StaffInput } from "@/lib/import/staff";

export type InviteFn = (input: { schoolId: string; email: string; role: InviteRole; redirectTo: string; fullName?: string }) => Promise<InviteResult>;
export type StaffError = { index: number; reason: string; detail?: string };
export type StaffResult = { invited: number; alreadyInvited: number; linked: number; errors: StaffError[] };

/**
 * Import PR B: every row goes through the existing inviteMember (passed in, no new privileged code).
 * Children are looked up only in the domain's school with the admin's session; an unknown
 * admission number is a row error and the parent is not invited. Links are inserted with the
 * admin's session, so RLS and the (school_id, student_id) foreign key are the final gate.
 */
export async function saveStaff(
  supabase: SupabaseClient, schoolId: string, rows: StaffInput[], invite: InviteFn, redirectTo: string,
): Promise<StaffResult> {
  if (rows.length > MAX_INVITES) throw new Error("import.errTooManyInvites");
  const res: StaffResult = { invited: 0, alreadyInvited: 0, linked: 0, errors: [] };

  const adms = [...new Set(rows.flatMap((r) => r.children))];
  const idOf = new Map<string, string>();
  if (adms.length) {
    const { data, error } = await supabase.from("students").select("id, admission_number").eq("school_id", schoolId).in("admission_number", adms);
    if (error) throw new Error("import.errSave");
    for (const s of (data ?? []) as { id: string; admission_number: string }[]) idOf.set(s.admission_number, s.id);
  }

  for (const [index, r] of rows.entries()) {
    const unknown = r.children.filter((c) => !idOf.has(c));
    if (unknown.length && unknown.length === r.children.length) {
      res.errors.push({ index, reason: "import.rowUnknownChild", detail: unknown.join(";") });
      continue;
    }
    const out = await invite({ schoolId, email: r.email, role: r.role, redirectTo, fullName: r.full_name });
    if (!out.ok) {
      if (out.error === "already_member") res.alreadyInvited++;
      else res.errors.push({ index, reason: "import.rowInviteFailed", detail: out.error });
      continue;
    }
    res.invited++;
    if (unknown.length) res.errors.push({ index, reason: "import.rowUnknownChild", detail: unknown.join(";") });
    const known = r.children.filter((c) => idOf.has(c));
    if (!known.length) continue;
    const { error } = await supabase.from("student_guardians").insert(
      known.map((c) => ({ school_id: schoolId, student_id: idOf.get(c)!, parent_membership_id: out.membershipId })),
    );
    if (error) res.errors.push({ index, reason: "import.rowLinkFailed" });
    else res.linked += known.length;
  }
  return res;
}
