"use server";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AttemptLimiter, clientIp } from "@/lib/attempt-limit";
import { rootDomain } from "@/lib/env";
import { requestOrigin } from "@/lib/find-school";
import { schoolHostname } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";
import { getTenant } from "@/lib/tenant-server";

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}$/;
/** Reset emails per (IP + email), per email and per IP in 15 minutes, so the form cannot spam an inbox. */
const resetLimiter = new AttemptLimiter({ perKey: 3, perEmail: 5, perIp: 20, windowMs: 15 * 60_000 });

/**
 * "Forgot password?" on a school (or the admin) domain. The reset link always goes back to the
 * host of the tenant that the server resolved for this request: the school's own sub-domain
 * (`{slug}.{PLATFORM_ROOT_DOMAIN}`) or `admin.{PLATFORM_ROOT_DOMAIN}`, never a host from the form
 * or a raw header. Every outcome shows the same message, so the form cannot tell which emails exist.
 */
export async function requestPasswordReset(formData: FormData): Promise<void> {
  const tenant = await getTenant();
  if (tenant.kind !== "school" && tenant.kind !== "admin") notFound();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (email.length <= 320 && EMAIL.test(email)) {
    const h = await headers();
    const ip = clientIp(h);
    if (resetLimiter.allowed(ip, email)) {
      resetLimiter.fail(ip, email); // counts every request, not only failures
      const root = rootDomain();
      const host = tenant.kind === "school" ? schoolHostname(tenant.slug, root) : `admin.${root}`;
      const { proto, port } = requestOrigin(h); // only protocol and port come from the request
      const supabase = await createClient();
      // The result is ignored on purpose: unknown address, rate limit and success look the same.
      await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${proto}//${host}${port}/auth/confirm` });
    }
  }
  redirect("/login/forgot?sent=1");
}
