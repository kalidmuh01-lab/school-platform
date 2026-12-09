import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { ApplicationInput } from "@/lib/affiliate-portal";
import { supabasePublicEnv } from "@/lib/env";

export type ApplicationResult = { ok: true } | { ok: false; error: "too_many" | "invalid_input" | "failed" };

/** Service role client. Only ever created inside src/server/privileged/. */
function adminClient(): SupabaseClient {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createSupabaseClient(supabasePublicEnv().url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Fix 7: a public "become a member" application, submitted by the server on the visitor's behalf.
 * 1. Permission: anyone may apply. The caller (src/app/become-member/actions.ts) has already run the
 *    bot trap, the form checks and the per-IP limit; there is no session to check.
 * 2. Smallest step: the database function, callable by the service role only. It checks every
 *    field again and keeps its per-email and per-hour caps.
 * 3. A platform audit row, with no personal data (the application row holds that).
 */
export async function submitAffiliateApplication(input: ApplicationInput): Promise<ApplicationResult> {
  const admin = adminClient();
  const { error } = await admin.rpc("submit_affiliate_application", input);
  if (error?.code === "54000") return { ok: false, error: "too_many" };
  if (error?.code === "23514") return { ok: false, error: "invalid_input" };
  if (error) return { ok: false, error: "failed" };
  await admin.from("audit_log").insert({
    school_id: null, actor_user_id: null, action: "affiliate_application",
    table_name: "affiliate_applications", record_id: null, details: {},
  });
  return { ok: true };
}
