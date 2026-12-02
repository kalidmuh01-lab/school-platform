"use server";

import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/session";
import { parseYearEnd } from "@/lib/year-end";

/** Applies the promotion. The database checks the admin, MFA and the school again. */
export async function closeYear(formData: FormData): Promise<void> {
  const { supabase, tenant, roles } = await requireAccess();
  if (tenant.kind !== "school" || !roles.includes("school_admin")) redirect("/dashboard");
  const input = parseYearEnd((k) => formData.get(k));
  if (!input) redirect("/year-end?error=invalid_input");
  const { data: year } = await supabase.from("academic_years").select("id")
    .eq("school_id", tenant.schoolId).eq("status", "active").maybeSingle();
  if (!year) redirect("/year-end?error=no_active_year");
  const { error } = await supabase.rpc("promote_year", {
    p_from_year: year.id, p_new_name: input.name, p_starts_on: input.startsOn, p_ends_on: input.endsOn, p_apply: true,
  });
  redirect(error ? `/year-end?error=${error.code === "23505" ? "duplicate" : "failed"}` : "/year-end?done=1");
}
