export type Role = "school_admin" | "teacher" | "parent";
export type Aal = "aal1" | "aal2";

export type AccessDenied = "no_membership" | "school_suspended" | "mfa_enroll" | "mfa_verify";
export type AccessDecision = { ok: true; roles: Role[] } | { ok: false; reason: AccessDenied };

export const ADMIN_ROLES: readonly Role[] = ["school_admin"];

/**
 * Decides what a signed-in user may do on a school's domain. The database (RLS) enforces
 * the same rules; this only chooses the right page and message.
 */
export function decideSchoolAccess(input: {
  schoolStatus: string;
  roles: readonly Role[];
  aal: Aal;
  hasVerifiedFactor: boolean;
  /** Owner's switch: false only on the test level. Default true. */
  requireMfa?: boolean;
}): AccessDecision {
  if (input.schoolStatus !== "active" && input.schoolStatus !== "leaving") {
    return { ok: false, reason: "school_suspended" };
  }
  const roles = [...new Set(input.roles)];
  if (roles.length === 0) return { ok: false, reason: "no_membership" };
  if (input.requireMfa !== false && roles.some((r) => ADMIN_ROLES.includes(r))) {
    if (!input.hasVerifiedFactor) return { ok: false, reason: "mfa_enroll" };
    if (input.aal !== "aal2") return { ok: false, reason: "mfa_verify" };
  }
  return { ok: true, roles };
}

/** The platform admin domain is only for super admins, always with MFA. */
export function decidePlatformAccess(input: {
  isSuperAdmin: boolean;
  aal: Aal;
  hasVerifiedFactor: boolean;
  requireMfa?: boolean;
}): { ok: true } | { ok: false; reason: Exclude<AccessDenied, "school_suspended"> } {
  if (!input.isSuperAdmin) return { ok: false, reason: "no_membership" };
  if (input.requireMfa === false) return { ok: true };
  if (!input.hasVerifiedFactor) return { ok: false, reason: "mfa_enroll" };
  if (input.aal !== "aal2") return { ok: false, reason: "mfa_verify" };
  return { ok: true };
}

export function toAal(value: unknown): Aal {
  return value === "aal2" ? "aal2" : "aal1";
}

/** MFA is on unless REQUIRE_ADMIN_MFA is exactly "false" (test level only). The database has the same switch. */
export function requireMfaFromEnv(value: string | undefined): boolean {
  return value?.trim().toLowerCase() !== "false";
}
