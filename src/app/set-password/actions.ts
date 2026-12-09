"use server";

import { redirect } from "next/navigation";
import { hasFreshEmailLinkProof } from "@/lib/password-proof";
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
  // Review 2026-12-09, finding 4: only right after an invitation or reset link, never from a plain sign-in.
  if (!hasFreshEmailLinkProof(data.claims.amr, Math.floor(Date.now() / 1000))) redirect("/set-password?error=expired");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/set-password?error=failed");
  // Fix 6: accept only the invitation of this domain's school (the invite link brought the person here).
  const tenant = await getTenant();
  await supabase.rpc("accept_my_invitations", { p_school: tenant.kind === "school" ? tenant.schoolId : null });
  // Platform domain: affiliates (invited from a member application) go to their member page.
  redirect(tenant.kind === "root" ? "/member" : "/dashboard");
}
