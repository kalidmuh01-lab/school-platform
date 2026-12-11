import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabasePublicEnv } from "@/lib/env";
import { requireMfaFromEnv } from "@/lib/access";

export type InviteRole = "school_admin" | "teacher" | "parent";
export type InviteResult =
  | { ok: true; membershipId: string }
  | { ok: false; error: "invalid_input" | "forbidden" | "already_member" | "failed" };

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[a-z]{2,63}$/i;

/** Service role client. Only ever created inside src/server/privileged/. */
function adminClient(): SupabaseClient {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createSupabaseClient(supabasePublicEnv().url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Invites a person to a school.
 * 1. Checks the caller's permission with the caller's own session (RLS applies).
 * 2. Service role does only the smallest step: create the auth user and send the invite email.
 * 3. The membership row is inserted with the caller's session, so RLS is the final gate,
 *    and the audit trigger records the caller as actor. An extra audit row records the email step.
 */
export async function inviteMember(
  caller: SupabaseClient,
  input: { schoolId: string; email: string; role: InviteRole; redirectTo: string; fullName?: string },
): Promise<InviteResult> {
  const email = input.email.trim().toLowerCase();
  const fullName = (input.fullName ?? "").trim().replace(/\s+/g, " ");
  if (!EMAIL.test(email) || !["school_admin", "teacher", "parent"].includes(input.role) || fullName.length > 100) {
    return { ok: false, error: "invalid_input" };
  }

  // 1. Permission, with the caller's own session.
  const { data: auth } = await caller.auth.getClaims();
  const callerId = auth?.claims?.sub;
  if (!callerId) return { ok: false, error: "forbidden" };
  // Same MFA switch as the pages and the database (private.is_aal2). Default: aal2 required.
  if (requireMfaFromEnv(process.env.REQUIRE_ADMIN_MFA) && auth?.claims?.aal !== "aal2") {
    return { ok: false, error: "forbidden" };
  }
  if (input.role === "school_admin") {
    const { data } = await caller.from("profiles").select("is_super_admin").eq("user_id", callerId).maybeSingle();
    if (data?.is_super_admin !== true) return { ok: false, error: "forbidden" };
  } else {
    const { data } = await caller.from("memberships").select("id")
      .eq("school_id", input.schoolId).eq("user_id", callerId)
      .eq("role", "school_admin").eq("status", "active").maybeSingle();
    if (!data) return { ok: false, error: "forbidden" };
  }

  // 2. Smallest privileged step: find or create the auth user (sends the invite email).
  // A new account gets the name the admin typed; the profile trigger copies it, and the person can
  // change it later. An existing account keeps its own name: one school never renames a person.
  const admin = adminClient();
  let userId: string | undefined;
  let createdHere = false;
  const invited = await admin.auth.admin.inviteUserByEmail(
    email, fullName ? { redirectTo: input.redirectTo, data: { full_name: fullName } } : { redirectTo: input.redirectTo },
  );
  if (invited.data.user) {
    userId = invited.data.user.id;
    createdHere = true;
  } else if (invited.error?.code === "email_exists") {
    // Existing account (e.g. a teacher elsewhere): no email; they accept by signing in on this school's domain (fix 6).
    const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
    userId = link.data.user?.id;
  }
  if (!userId) return { ok: false, error: "failed" };

  // 3. Membership with the caller's session: RLS decides.
  const { data: row, error } = await caller.from("memberships")
    .insert({ school_id: input.schoolId, user_id: userId, role: input.role, status: "invited", invited_by: callerId })
    .select("id").single();
  if (error || !row) {
    // Undo the smallest step only for an account nobody uses: not a duplicate (23505: the person
    // already has this role) and no membership in any school. Supabase returns an existing,
    // unconfirmed user on a repeated invite, so "created here" alone is not enough.
    const unused = createdHere && error?.code !== "23505" && (await hasNoMemberships(admin, userId));
    if (unused) {
      await admin.auth.admin.deleteUser(userId);
      await admin.from("audit_log").insert({
        school_id: input.schoolId, actor_user_id: callerId, action: "invite_rolled_back",
        table_name: "memberships", record_id: null, details: { role: input.role, reason: error?.code ?? "no_row" },
      });
    }
    return { ok: false, error: error?.code === "23505" ? "already_member" : "forbidden" };
  }

  await admin.from("audit_log").insert({
    school_id: input.schoolId, actor_user_id: callerId, action: "invite_sent",
    table_name: "memberships", record_id: row.id, details: { role: input.role },
  });
  return { ok: true, membershipId: row.id };
}

/** True only when the user has no membership in any school. On a read error, assume in use. */
async function hasNoMemberships(admin: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await admin.from("memberships").select("id").eq("user_id", userId).limit(1);
  return !error && Array.isArray(data) && data.length === 0;
}
