"use server";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { applyLimiter, isBot, parseApplicationForm } from "@/lib/affiliate-portal";
import { clientIp } from "@/lib/attempt-limit";
import { logError } from "@/lib/error-log";
import { createClient } from "@/lib/supabase/server";
import { getTenant } from "@/lib/tenant-server";

/**
 * Public application to become an affiliate. No login: the database function checks every
 * field and limits per email and in total; this server limits per IP. A bot (hidden field
 * filled) is told "thank you" and nothing is stored.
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
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_affiliate_application", input!);
  if (error?.code === "54000") to("error=too_many");
  if (error?.code === "23514") to("error=invalid_input");
  if (error) {
    await logError(supabase, "action:become-member.apply", error);
    to("error=failed");
  }
  to("done=1");
}
