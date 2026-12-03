"use server";

import { redirect } from "next/navigation";
import { buildSchoolExport } from "@/lib/export";
import { requireAccess } from "@/lib/session";
import { logError } from "@/lib/error-log";

/** Admin with MFA (checked again by RLS and storage policies on every step). */
export async function createExport(): Promise<void> {
  const { supabase, tenant, roles } = await requireAccess();
  if (tenant.kind !== "school" || !roles.includes("school_admin")) redirect("/dashboard");
  const { data: row, error } = await supabase.from("data_exports").insert({ school_id: tenant.schoolId }).select("id").single();
  if (error || !row) redirect("/export?error=failed");
  const path = `${tenant.schoolId}/${row.id}.zip`;
  try {
    const zip = await buildSchoolExport(supabase, tenant.schoolId);
    const { error: upErr } = await supabase.storage.from("exports").upload(path, zip, { contentType: "application/zip" });
    if (upErr) throw new Error(upErr.message);
    await supabase.from("data_exports").update({ status: "ready", file_path: path }).eq("id", row.id);
  } catch (e) {
    await logError(supabase, "action:export.create", e, tenant.schoolId);
    await supabase.from("data_exports").update({ status: "failed" }).eq("id", row.id);
    redirect("/export?error=failed");
  }
  redirect("/export?done=1");
}
