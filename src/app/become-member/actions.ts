"use server";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { applyLimiter, isBot, parseApplicationForm } from "@/lib/affiliate-portal";
import { clientIp } from "@/lib/attempt-limit";
import { logError } from "@/lib/error-log";
import { createClient } from "@/lib/supabase/server";
import { getTenant } from "@/lib/tenant-server";
import { submitAffiliateApplication, type ApplicationResult } from "@/server/privileged/affiliate-application";

/**
 * Public application to become an affiliate. No login. This server checks the bot trap, the form
 * and the per-IP limit, then submits through src/server/privileged/ (fix 7: the public API cannot
 * submit directly). The database checks every field again and limits per email and in total.
 * A bot (hidden field filled) is told "thank you" and nothing is stored.
 */
export async function applyAsMember(formData: FormData): Promise<void> {
  if ((await getTenant()).kind !== "root") notFound();
  const lang = formData.get("locale") === "so" ? "lang=so&" : "";
  const to = (q: string): never => redirect(`/become-member?${lang}${q}`);
  if (isBot(formData)) to("done=1");
  const input = parseApplicationForm(formData);
  if (!input) to("error=invalid_input");
  const ip = clientIp(await headers());
  if (!applyLimiter.allowed(ip, input!.p_email)) to("error=too_many");
  applyLimiter.fail(ip, input!.p_email); // counts every application, not only failures
  let result: ApplicationResult;
  try {
    result = await submitAffiliateApplication(input!);
  } catch (e) {
    await logError(await createClient(), "action:become-member.apply", e);
    return to("error=failed");
  }
  if (!result.ok) {
    if (result.error === "failed") await logError(await createClient(), "action:become-member.apply", new Error("submit failed"));
    to(`error=${result.error}`);
  }
  to("done=1");
}
