"use server";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { isLeadStatus } from "@/lib/affiliate-portal";
import { rootDomain } from "@/lib/env";
import { logError } from "@/lib/error-log";
import { inviteRedirect } from "@/lib/platform";
import { requireAccess } from "@/lib/session";
import { UUID } from "@/lib/validate";
import { approveAffiliateApplication } from "@/server/privileged/affiliate-invite";

/** Member applications and school leads (super admin console). RLS is the gate for every write. */
async function requirePlatform() {
  const ctx = await requireAccess();
  if (ctx.tenant.kind !== "admin") notFound();
  return ctx;
}

const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

export async function approveApplication(formData: FormData): Promise<void> {
  const { supabase } = await requirePlatform();
  const id = str(formData, "applicationId");
  const back = (q: string): never => redirect(`/platform/affiliates/applications?${q}`);
  if (!UUID.test(id)) back("error=invalid_input");
  // The invite link opens the platform domain: /auth/confirm -> /set-password -> /member.
  const redirectTo = inviteRedirect(rootDomain(), (await headers()).get("host") ?? "");
  const result = await approveAffiliateApplication(supabase, { applicationId: id, redirectTo });
  if (!result.ok) {
    if (result.error === "failed") await logError(supabase, "action:affiliates.approveApplication", "approve failed");
    back(`error=${result.error}`);
  }
  back("done=approved");
}

export async function rejectApplication(formData: FormData): Promise<void> {
  const { supabase } = await requirePlatform();
  const id = str(formData, "applicationId");
  const back = (q: string): never => redirect(`/platform/affiliates/applications?${q}`);
  if (!UUID.test(id)) back("error=invalid_input");
  const { data, error } = await supabase.from("affiliate_applications")
    .update({ status: "rejected" }).eq("id", id).eq("status", "new").select("id");
  if (error) {
    await logError(supabase, "action:affiliates.rejectApplication", error);
    back("error=failed");
  }
  if (!data?.length) back("error=not_new");
  back("done=rejected");
}

export async function updateLead(formData: FormData): Promise<void> {
  const { supabase } = await requirePlatform();
  const id = str(formData, "leadId");
  const filter = str(formData, "filter");
  const keep = isLeadStatus(filter) ? `status=${filter}&` : "";
  const back = (q: string): never => redirect(`/platform/affiliates/leads?${keep}${q}`);
  const status = str(formData, "status");
  const note = str(formData, "admin_note");
  if (!UUID.test(id) || !isLeadStatus(status) || note.length > 1000) back("error=invalid_input");
  const { data, error } = await supabase.from("affiliate_school_leads")
    .update({ status, admin_note: note === "" ? null : note }).eq("id", id).select("id");
  if (error) {
    await logError(supabase, "action:affiliates.updateLead", error);
    back("error=failed");
  }
  if (!data?.length) back("error=forbidden");
  back("done=saved");
}
