import { redirect } from "next/navigation";
import { decidePlatformAccess, decideSchoolAccess, requireMfaFromEnv, toAal, type Role } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { getTenant } from "@/lib/tenant-server";
import type { Tenant } from "@/lib/tenant";

export type SessionContext = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  tenant: Tenant;
  roles: Role[];
};

/** Signed-in user's id and MFA state, or null. Uses the verified JWT, not the cookie payload. */
export async function currentUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  const factors = await supabase.auth.mfa.listFactors();
  const hasVerifiedFactor = (factors.data?.totp ?? []).some((f) => f.status === "verified");
  return { supabase, userId: claims.sub, aal: toAal(claims.aal), hasVerifiedFactor };
}

/**
 * Guards every protected page. The user must have an active membership in the school of
 * this domain (checked with their own session, so RLS applies). Otherwise they are signed out.
 */
export async function requireAccess(): Promise<SessionContext> {
  const tenant = await getTenant();
  if (tenant.kind === "root" || tenant.kind === "unknown") redirect("/");
  const user = await currentUser();
  if (!user) redirect("/login");
  const { supabase, userId, aal, hasVerifiedFactor } = user;

  if (tenant.kind === "admin") {
    const { data: profile } = await supabase
      .from("profiles").select("is_super_admin").eq("user_id", userId).maybeSingle();
    const decision = decidePlatformAccess({ isSuperAdmin: profile?.is_super_admin === true, aal, hasVerifiedFactor, requireMfa: requireMfaFromEnv(process.env.REQUIRE_ADMIN_MFA) });
    if (!decision.ok) redirectFor(decision.reason);
    return { supabase, userId, tenant, roles: [] };
  }

  const { data: rows } = await supabase
    .from("memberships").select("role")
    .eq("school_id", tenant.schoolId).eq("user_id", userId).eq("status", "active");
  const decision = decideSchoolAccess({
    schoolStatus: tenant.status,
    roles: (rows ?? []).map((r) => r.role as Role),
    aal,
    hasVerifiedFactor,
    requireMfa: requireMfaFromEnv(process.env.REQUIRE_ADMIN_MFA),
  });
  if (!decision.ok) redirectFor(decision.reason);
  return { supabase, userId, tenant, roles: decision.roles };
}

function redirectFor(reason: string): never {
  if (reason === "mfa_enroll" || reason === "mfa_verify") redirect("/mfa");
  // Wrong school, disabled or suspended: sign out (route handler can clear cookies).
  redirect(`/logout?reason=${encodeURIComponent(reason)}`);
}
