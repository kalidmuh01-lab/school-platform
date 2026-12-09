"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { clientIp, mfaLimiter } from "@/lib/attempt-limit";
import { createClient } from "@/lib/supabase/server";
import { throttleAllowed, throttleFail, throttleSucceed } from "@/server/privileged/auth-throttle";

export async function verifyMfa(formData: FormData): Promise<void> {
  const factorId = String(formData.get("factorId") ?? "");
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!/^[0-9a-f-]{36}$/i.test(factorId) || !/^\d{6}$/.test(code)) redirect("/mfa?error=code");
  const supabase = await createClient();
  // R19: limit code guessing per IP + user, per user, and per IP.
  const { data: claims } = await supabase.auth.getClaims();
  const user = String(claims?.claims?.sub ?? "anonymous");
  const ip = clientIp(await headers());
  // Memory first (cheap), then the shared count in the database (holds across server instances).
  if (!mfaLimiter.allowed(ip, user)) redirect("/mfa?error=too_many");
  if ((await throttleAllowed("mfa", ip, user)) === false) redirect("/mfa?error=too_many");
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) {
    mfaLimiter.fail(ip, user);
    await throttleFail("mfa", ip, user);
    redirect("/mfa?error=code");
  }
  mfaLimiter.succeed(ip, user);
  await throttleSucceed("mfa", ip, user);
  redirect("/dashboard");
}
