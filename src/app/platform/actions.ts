"use server";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { logError } from "@/lib/error-log";
import { inviteRedirect, nextStatus, parseCreateSchool, schoolHostname } from "@/lib/platform";
import { requireAccess } from "@/lib/session";
import { UUID } from "@/lib/validate";
import { inviteMember } from "@/server/privileged/invite";
import { applyReferral } from "./affiliates/referral";

/**
 * Super admin console actions. Only on the admin host, only for a super admin (requireAccess
 * checks the platform rules). The database checks it again on every write: create_school and
 * the schools/memberships policies require super admin with aal2. The school id in a form only
 * picks which school; it is never proof of access.
 */
async function requirePlatform() {
  const ctx = await requireAccess();
  if (ctx.tenant.kind !== "admin") notFound();
  return ctx;
}

function back(id: string, q: string): never {
  redirect(`/platform/schools/${id}?${q}`);
}

export async function createSchool(formData: FormData): Promise<void> {
  const { supabase } = await requirePlatform();
  const input = parseCreateSchool(formData);
  if (!input) redirect("/platform/schools/new?error=invalid_input");
  const root = process.env.PLATFORM_ROOT_DOMAIN ?? "";
  if (!root) redirect("/platform/schools/new?error=failed");
  const { data, error } = await supabase.rpc("create_school", {
    p_name: input.name,
    p_slug: input.slug,
    p_hostname: schoolHostname(input.slug, root),
    p_template: input.template,
    p_locale: input.locale,
  });
  if (error || typeof data !== "string") {
    if (error?.code === "23505") redirect("/platform/schools/new?error=slug_taken");
    if (error?.code === "42501") redirect("/platform/schools/new?error=forbidden");
    if (error?.code === "22023" || error?.code === "23514") redirect("/platform/schools/new?error=invalid_input");
    await logError(supabase, "action:platform.createSchool", error ?? "no id returned");
    redirect("/platform/schools/new?error=failed");
  }
  // Optional affiliate referral code: the school exists either way; a bad code shows on its page.
  const code = String(formData.get("referral_code") ?? "").trim();
  if (code) {
    const ref = await applyReferral(supabase, data, code, new Date().toISOString().slice(0, 10));
    if (!ref.ok) back(data, `done=created&aerror=${ref.error}#affiliate`);
  }
  back(data, "done=created");
}

export async function inviteSchoolAdmin(formData: FormData): Promise<void> {
  const { supabase } = await requirePlatform();
  const schoolId = String(formData.get("schoolId") ?? "");
  if (!UUID.test(schoolId)) redirect("/platform/schools?error=invalid_input");

  const { data: admins, error: listError } = await supabase.rpc("school_admin_list", { p_school: schoolId });
  if (listError) back(schoolId, listError.code === "42501" ? "error=forbidden" : "error=failed");
  if ((admins ?? []).filter((a: { status: string }) => a.status !== "disabled").length >= 2) back(schoolId, "error=admin_limit");

  const { data: domain } = await supabase.from("school_domains").select("hostname")
    .eq("school_id", schoolId).eq("kind", "subdomain").order("created_at").limit(1).maybeSingle();
  if (!domain) back(schoolId, "error=failed");

  const result = await inviteMember(supabase, {
    schoolId,
    email: String(formData.get("email") ?? ""),
    role: "school_admin",
    redirectTo: inviteRedirect(domain!.hostname, (await headers()).get("host") ?? ""),
  });
  back(schoolId, result.ok ? "done=invited" : `error=${result.error}`);
}

export async function changeSchoolStatus(formData: FormData): Promise<void> {
  const { supabase } = await requirePlatform();
  const schoolId = String(formData.get("schoolId") ?? "");
  const action = String(formData.get("action") ?? "");
  if (!UUID.test(schoolId)) redirect("/platform/schools?error=invalid_input");

  const { data: school } = await supabase.from("schools").select("slug, status").eq("id", schoolId).maybeSingle();
  if (!school) redirect("/platform/schools?error=forbidden");
  const target = nextStatus(school.status, action);
  if (!target) back(schoolId, "error=bad_status");
  if (target === "leaving" && String(formData.get("confirm") ?? "").trim() !== school.slug) back(schoolId, "error=confirm");

  // Only rows still in the status we read are changed. The database sets leaving_requested_at (R10).
  const { data, error } = await supabase.from("schools").update({ status: target })
    .eq("id", schoolId).eq("status", school.status).select("id");
  if (error) {
    if (error.code !== "42501") await logError(supabase, "action:platform.changeSchoolStatus", error);
    back(schoolId, error.code === "42501" ? "error=forbidden" : "error=failed");
  }
  if (!data?.length) back(schoolId, "error=forbidden");
  const done = target === "suspended" ? "suspended" : target === "active" ? "reactivated" : "deletion_requested";
  back(schoolId, `done=${done}`);
}
