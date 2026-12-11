"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { rootDomain } from "@/lib/env";
import { schoolInviteRedirect } from "@/lib/platform";
import { requireAccess } from "@/lib/session";
import { inviteMember, type InviteRole } from "@/server/privileged/invite";

async function requireSchoolAdmin() {
  const ctx = await requireAccess();
  if (ctx.tenant.kind !== "school" || !ctx.roles.includes("school_admin")) redirect("/dashboard");
  return { ...ctx, tenant: ctx.tenant };
}

export async function invite(formData: FormData): Promise<void> {
  const { supabase, tenant } = await requireSchoolAdmin();
  const role = String(formData.get("role") ?? "");
  if (role !== "teacher" && role !== "parent") redirect("/members?error=invalid_input");
  // Fix 5: the invite link goes to this school's own sub-domain, built from its slug, never from the Host header.
  const redirectTo = schoolInviteRedirect(tenant.slug, rootDomain(), (await headers()).get("host") ?? "");
  const result = await inviteMember(supabase, {
    schoolId: tenant.schoolId,
    email: String(formData.get("email") ?? ""),
    fullName: String(formData.get("fullName") ?? ""),
    role: role as InviteRole,
    redirectTo,
  });
  redirect(result.ok ? "/members?done=invited" : `/members?error=${result.error}`);
}

export async function disable(formData: FormData): Promise<void> {
  const { supabase } = await requireSchoolAdmin();
  const id = String(formData.get("membershipId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/members?error=invalid_input");
  // RLS only allows this for teachers and parents in the admin's own school.
  const { data } = await supabase.from("memberships").update({ status: "disabled" }).eq("id", id).select("id");
  redirect(data?.length ? "/members?done=disabled" : "/members?error=forbidden");
}
