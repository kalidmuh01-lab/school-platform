import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabasePublicEnv } from "@/lib/env";

export type ThrottleScope = "login" | "mfa";

/** Service role client. Only ever created inside src/server/privileged/. */
function adminClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  return createSupabaseClient(supabasePublicEnv().url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Security review 2026-12-09, finding 3: failed sign-in and MFA attempts counted in the database,
 * so the limit holds across every server instance (the memory limiter in src/lib/attempt-limit.ts
 * only sees one instance and stays as the first layer).
 * 1. Permission: there is no session yet (this runs before sign-in); the caller has already
 *    checked the form. The database functions are callable by the service role only.
 * 2. Smallest step: one function call. The database stores only SHA-256 hashes of IP and email.
 * 3. No audit row: failed sign-ins are not school events, and a row per guess would flood the log.
 *
 * On a database error the answer is null: the caller then relies on the memory limiter alone
 * (a broken counter must not lock every school out).
 */
export async function throttleAllowed(scope: ThrottleScope, ip: string, email: string): Promise<boolean | null> {
  const admin = adminClient();
  if (!admin) return null;
  const { data, error } = await admin.rpc("auth_throttle_allowed", { p_scope: scope, p_ip: ip, p_email: email });
  return error || typeof data !== "boolean" ? null : data;
}

export async function throttleFail(scope: ThrottleScope, ip: string, email: string): Promise<void> {
  await adminClient()?.rpc("auth_throttle_fail", { p_scope: scope, p_ip: ip, p_email: email });
}

export async function throttleSucceed(scope: ThrottleScope, ip: string, email: string): Promise<void> {
  await adminClient()?.rpc("auth_throttle_succeed", { p_scope: scope, p_ip: ip, p_email: email });
}
