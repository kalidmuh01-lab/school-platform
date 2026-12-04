import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireMfaFromEnv } from "@/lib/access";
import { supabasePublicEnv } from "@/lib/env";

export type ApproveResult =
  | { ok: true; affiliateId: string }
  | { ok: false; error: "invalid_input" | "forbidden" | "not_new" | "already_affiliate" | "failed" };

/** Service role client. Only ever created inside src/server/privileged/. */
function adminClient(): SupabaseClient {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createSupabaseClient(supabasePublicEnv().url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Approves a member application: the person gets an affiliate row with a login.
 * 1. Checks with the caller's own session: super admin with MFA; the application is read through
 *    RLS (only a super admin with aal2 sees it) and must still be new.
 * 2. Service role does only the smallest step: find or create the auth user and send the invite
 *    email (link to the platform domain: /auth/confirm -> /set-password -> /member).
 * 3. The affiliate row and the application status are written with the caller's session, so RLS
 *    is the final gate and the audit triggers record the caller. An extra audit row records the
 *    email step. If step 3 fails, a user created in step 2 that nobody uses is removed again.
 */
export async function approveAffiliateApplication(
  caller: SupabaseClient,
  input: { applicationId: string; redirectTo: string },
): Promise<ApproveResult> {
  const { data: auth } = await caller.auth.getClaims();
  const callerId = auth?.claims?.sub;
  if (!callerId) return { ok: false, error: "forbidden" };
  if (requireMfaFromEnv(process.env.REQUIRE_ADMIN_MFA) && auth?.claims?.aal !== "aal2") {
    return { ok: false, error: "forbidden" };
  }
  const { data: profile } = await caller.from("profiles").select("is_super_admin").eq("user_id", callerId).maybeSingle();
  if (profile?.is_super_admin !== true) return { ok: false, error: "forbidden" };

  const { data: app } = await caller.from("affiliate_applications")
    .select("id, full_name, email, phone, status").eq("id", input.applicationId).maybeSingle();
  if (!app) return { ok: false, error: "forbidden" };
  if (app.status !== "new") return { ok: false, error: "not_new" };

  // 2. Smallest privileged step.
  const admin = adminClient();
  let userId: string | undefined;
  let createdHere = false;
  const invited = await admin.auth.admin.inviteUserByEmail(app.email, { redirectTo: input.redirectTo });
  if (invited.data.user) {
    userId = invited.data.user.id;
    createdHere = true;
  } else if (invited.error?.code === "email_exists") {
    // Existing account (e.g. a teacher): no email; they sign in on the member page with it.
    const link = await admin.auth.admin.generateLink({ type: "magiclink", email: app.email });
    userId = link.data.user?.id;
  }
  if (!userId) return { ok: false, error: "failed" };

  // 3. With the caller's session.
  const { data: aff, error } = await caller.from("affiliates")
    .insert({ user_id: userId, full_name: app.full_name, email: app.email, phone: app.phone })
    .select("id").single();
  if (error || !aff) {
    if (createdHere && error?.code !== "23505" && (await isUnused(admin, userId))) {
      await admin.auth.admin.deleteUser(userId);
    }
    return { ok: false, error: error?.code === "23505" ? "already_affiliate" : "failed" };
  }
  const { data: done } = await caller.from("affiliate_applications")
    .update({ status: "approved", affiliate_id: aff.id }).eq("id", app.id).eq("status", "new").select("id");
  if (!done?.length) return { ok: false, error: "not_new" };

  await admin.from("audit_log").insert({
    school_id: null, actor_user_id: callerId, action: "affiliate_invite_sent",
    table_name: "affiliates", record_id: aff.id, details: { application_id: app.id, existing_account: !createdHere },
  });
  return { ok: true, affiliateId: aff.id };
}

/** True only when the user has no membership and no affiliate row. On a read error, assume in use. */
async function isUnused(admin: SupabaseClient, userId: string): Promise<boolean> {
  const [m, a] = await Promise.all([
    admin.from("memberships").select("id").eq("user_id", userId).limit(1),
    admin.from("affiliates").select("id").eq("user_id", userId).limit(1),
  ]);
  return !m.error && !a.error && m.data?.length === 0 && a.data?.length === 0;
}
