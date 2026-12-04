import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeReferralCode } from "@/lib/affiliates";
import type { AffFail } from "./shared";

/**
 * Links a school to the affiliate with this referral code (or changes the link). Runs with the
 * super admin's own session: RLS (super admin with aal2) decides; the database audits the change.
 */
export async function applyReferral(
  supabase: SupabaseClient, schoolId: string, rawCode: string, referredOn: string,
): Promise<{ ok: true } | { ok: false; error: AffFail; cause?: unknown }> {
  const code = normalizeReferralCode(rawCode);
  if (!code) return { ok: false, error: "unknown_code" };
  const { data: affiliate, error: findError } = await supabase.from("affiliates").select("id").eq("referral_code", code).maybeSingle();
  if (findError) return { ok: false, error: mapError(findError.code), cause: findError };
  if (!affiliate) return { ok: false, error: "unknown_code" };

  const { data: existing } = await supabase.from("school_referrals").select("id").eq("school_id", schoolId).maybeSingle();
  const { error } = existing
    ? await supabase.from("school_referrals")
      .update({ affiliate_id: affiliate.id, referred_on: referredOn, ended_on: null }).eq("id", existing.id)
    : await supabase.from("school_referrals")
      .insert({ school_id: schoolId, affiliate_id: affiliate.id, referred_on: referredOn });
  if (error) return { ok: false, error: mapError(error.code), cause: error };
  return { ok: true };
}

/** Postgres error code -> notice. */
export function mapError(code: string | undefined): AffFail {
  if (code === "42501") return "forbidden";
  if (code === "22023" || code === "23514" || code === "22P02" || code === "23503") return "invalid_input";
  return "failed";
}
