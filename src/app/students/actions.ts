"use server";

import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/session";
import { parseStudentForm, UUID } from "@/lib/validate";

async function requireSchoolAdmin() {
  const ctx = await requireAccess();
  if (ctx.tenant.kind !== "school" || !ctx.roles.includes("school_admin")) redirect("/dashboard");
  return { ...ctx, tenant: ctx.tenant };
}

export async function createStudent(formData: FormData): Promise<void> {
  const { supabase, tenant } = await requireSchoolAdmin();
  const input = parseStudentForm(formData);
  if (!input) redirect("/students/new?error=invalid_input");
  // school_id comes from the domain's school; RLS checks the admin's membership in it.
  const { data, error } = await supabase.from("students").insert({ ...input, school_id: tenant.schoolId }).select("id").single();
  if (error || !data) redirect(`/students/new?error=${error?.code === "23505" ? "duplicate" : "forbidden"}`);
  redirect(`/students/${data.id}`);
}

export async function linkGuardian(formData: FormData): Promise<void> {
  const { supabase, tenant } = await requireSchoolAdmin();
  const studentId = String(formData.get("studentId") ?? "");
  const membershipId = String(formData.get("membershipId") ?? "");
  const relationship = String(formData.get("relationship") ?? "guardian");
  if (!UUID.test(studentId) || !UUID.test(membershipId) || !["mother", "father", "guardian", "other"].includes(relationship)) {
    redirect("/students?error=invalid_input");
  }
  const { error } = await supabase.from("student_guardians")
    .insert({ school_id: tenant.schoolId, student_id: studentId, parent_membership_id: membershipId, relationship });
  redirect(`/students/${studentId}${error ? "?error=forbidden" : ""}`);
}

export async function unlinkGuardian(formData: FormData): Promise<void> {
  const { supabase } = await requireSchoolAdmin();
  const studentId = String(formData.get("studentId") ?? "");
  const linkId = String(formData.get("linkId") ?? "");
  if (!UUID.test(studentId) || !UUID.test(linkId)) redirect("/students?error=invalid_input");
  await supabase.from("student_guardians").delete().eq("id", linkId);
  redirect(`/students/${studentId}`);
}
