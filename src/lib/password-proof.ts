/**
 * Security review 2026-12-09, finding 4: a password may only be set right after the person opened
 * an invitation or reset link from their email. Those links sign in with method "otp" (verified
 * in staging for invite, recovery and email links); a password sign-in has method "password".
 * So a signed-in session on a shared computer cannot quietly change the password.
 */
export const EMAIL_LINK_MAX_AGE_S = 60 * 60;

type Amr = { method?: unknown; timestamp?: unknown };

export function hasFreshEmailLinkProof(
  amr: unknown,
  nowSeconds: number = Math.floor(Date.now() / 1000),
  maxAgeS = EMAIL_LINK_MAX_AGE_S,
): boolean {
  if (!Array.isArray(amr)) return false;
  return (amr as Amr[]).some((a) =>
    a?.method === "otp"
    && typeof a.timestamp === "number"
    && a.timestamp <= nowSeconds + 60
    && nowSeconds - a.timestamp <= maxAgeS);
}
