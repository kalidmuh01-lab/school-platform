"use server";

import { notFound, redirect } from "next/navigation";
import { parseLeadForm } from "@/lib/affiliate-portal";
import { logError } from "@/lib/error-log";
import { currentUser } from "@/lib/session";
import { getTenant } from "@/lib/tenant-server";

/**
 * An affiliate registers a school they are talking to. Runs with the affiliate's own session:
 * the database sets the affiliate (never taken from the form), checks that they are active,
 * keeps one open lead per school and limits the number per day.
 */
export async function addSchoolLead(formData: FormData): Promise<void> {
  if ((await getTenant()).kind !== "root") notFound();
  const lang = formData.get("locale") === "so" ? "lang=so&" : "";
  const to = (q: string): never => redirect(`/member?${lang}${q}#leads`);
  const user = await currentUser();
  if (!user) redirect("/member");
  const input = parseLeadForm(formData);
  if (!input) to("error=invalid_input");
  const { error } = await user.supabase.from("affiliate_school_leads").insert(input!);
  if (error?.code === "23505") to("error=taken");
  if (error?.code === "54000") to("error=too_many");
  if (error?.code === "42501") to("error=not_active");
  if (error?.code === "23514") to("error=invalid_input");
  if (error) {
    await logError(user.supabase, "action:member.addLead", error);
    to("error=failed");
  }
  to("done=added");
}
