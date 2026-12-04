"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getTenant } from "@/lib/tenant-server";

export async function setPassword(formData: FormData): Promise<void> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 10 || password.length > 200) redirect("/set-password?error=short");
  if (password !== confirm) redirect("/set-password?error=mismatch");
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect((await getTenant()).kind === "root" ? "/member" : "/login");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/set-password?error=failed");
  await supabase.rpc("accept_my_invitations");
  // Platform domain: affiliates (invited from a member application) go to their member page.
  redirect((await getTenant()).kind === "root" ? "/member" : "/dashboard");
}
