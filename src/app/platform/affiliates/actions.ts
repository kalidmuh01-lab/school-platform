"use server";

import { notFound, redirect } from "next/navigation";
import { parseAffiliateForm, parseIsoDate, parsePaymentForm } from "@/lib/affiliates";
import { logError } from "@/lib/error-log";
import { isCurrency, monthRange } from "@/lib/money";
import { requireAccess } from "@/lib/session";
import { UUID } from "@/lib/validate";
import { applyReferral, mapError } from "./referral";
import type { AffFail } from "./shared";

/**
 * Affiliate program actions. Only on the admin host, only for a super admin (requireAccess).
 * Every write runs with the super admin's own session: RLS requires super admin with aal2, the
 * database calculates commissions and writes the audit log. Ids in a form only pick a row; they
 * are never proof of access. No money moves: payments and payouts are recorded by hand.
 */
async function requirePlatform() {
  const ctx = await requireAccess();
  if (ctx.tenant.kind !== "admin") notFound();
  return ctx;
}

const today = () => new Date().toISOString().slice(0, 10);
const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

function toAffiliate(id: string, q: string): never {
  redirect(`/platform/affiliates/${id}?${q}`);
}
function toSchool(id: string, q: string): never {
  redirect(`/platform/schools/${id}?${q}#affiliate`);
}

async function fail(supabase: Parameters<typeof logError>[0], source: string, error: { code?: string } | null, mapped?: AffFail): Promise<AffFail> {
  const e = mapped ?? mapError(error?.code);
  if (e === "failed") await logError(supabase, `action:affiliates.${source}`, error ?? "no row");
  return e;
}

export async function createAffiliate(formData: FormData): Promise<void> {
  const { supabase } = await requirePlatform();
  const input = parseAffiliateForm(formData);
  if (!input) redirect("/platform/affiliates/new?error=invalid_input");
  const { data, error } = await supabase.from("affiliates").insert(input).select("id").single();
  if (error || !data) redirect(`/platform/affiliates/new?error=${await fail(supabase, "create", error)}`);
  toAffiliate(data.id, "done=created");
}

export async function updateAffiliate(formData: FormData): Promise<void> {
  const { supabase } = await requirePlatform();
  const id = str(formData, "affiliateId");
  if (!UUID.test(id)) redirect("/platform/affiliates?error=invalid_input");
  const input = parseAffiliateForm(formData);
  if (!input) toAffiliate(id, "error=invalid_input");
  const { data, error } = await supabase.from("affiliates").update(input).eq("id", id).select("id");
  if (error) toAffiliate(id, `error=${await fail(supabase, "update", error)}`);
  if (!data?.length) toAffiliate(id, "error=forbidden");
  toAffiliate(id, "done=saved");
}

/** Marks every owed line of one affiliate, month and currency as paid (one atomic update). */
export async function markCommissionsPaid(formData: FormData): Promise<void> {
  const { supabase } = await requirePlatform();
  const id = str(formData, "affiliateId");
  if (!UUID.test(id)) redirect("/platform/affiliates?error=invalid_input");
  const month = str(formData, "month");
  const range = monthRange(month);
  const currency = str(formData, "currency");
  const reference = str(formData, "payout_reference");
  const back = (q: string) => toAffiliate(id, `month=${month}&${q}#lines`);
  if (!range || !isCurrency(currency) || reference.length < 1 || reference.length > 120) back("error=invalid_input");
  const { data, error } = await supabase.from("affiliate_commissions")
    .update({ status: "paid", payout_reference: reference })
    .eq("affiliate_id", id).eq("currency", currency).eq("status", "owed")
    .gte("payment_date", range!.from).lt("payment_date", range!.to)
    .select("id");
  if (error) back(`error=${await fail(supabase, "markPaid", error)}`);
  if (!data?.length) back("error=not_owed");
  back("done=marked_paid");
}

export async function setSchoolReferral(formData: FormData): Promise<void> {
  const { supabase } = await requirePlatform();
  const schoolId = str(formData, "schoolId");
  if (!UUID.test(schoolId)) redirect("/platform/schools?error=invalid_input");
  const referredOn = parseIsoDate(str(formData, "referred_on")) ?? today();
  const result = await applyReferral(supabase, schoolId, str(formData, "code"), referredOn);
  if (!result.ok) toSchool(schoolId, `aerror=${await fail(supabase, "setReferral", result.cause as { code?: string } | null, result.error)}`);
  toSchool(schoolId, "adone=referral_set");
}

export async function endSchoolReferral(formData: FormData): Promise<void> {
  const { supabase } = await requirePlatform();
  const schoolId = str(formData, "schoolId");
  if (!UUID.test(schoolId)) redirect("/platform/schools?error=invalid_input");
  const endedOn = parseIsoDate(str(formData, "ended_on"));
  if (!endedOn) toSchool(schoolId, "aerror=invalid_input");
  const { data, error } = await supabase.from("school_referrals").update({ ended_on: endedOn }).eq("school_id", schoolId).select("id");
  if (error) toSchool(schoolId, `aerror=${await fail(supabase, "endReferral", error)}`);
  if (!data?.length) toSchool(schoolId, "aerror=forbidden");
  toSchool(schoolId, "adone=referral_ended");
}

export async function removeSchoolReferral(formData: FormData): Promise<void> {
  const { supabase } = await requirePlatform();
  const schoolId = str(formData, "schoolId");
  if (!UUID.test(schoolId)) redirect("/platform/schools?error=invalid_input");
  if (formData.get("confirm") !== "yes") toSchool(schoolId, "aerror=confirm");
  const { data, error } = await supabase.from("school_referrals").delete().eq("school_id", schoolId).select("id");
  if (error) toSchool(schoolId, `aerror=${await fail(supabase, "removeReferral", error)}`);
  if (!data?.length) toSchool(schoolId, "aerror=forbidden");
  toSchool(schoolId, "adone=referral_removed");
}

export async function recordSchoolPayment(formData: FormData): Promise<void> {
  const { supabase } = await requirePlatform();
  const schoolId = str(formData, "schoolId");
  if (!UUID.test(schoolId)) redirect("/platform/schools?error=invalid_input");
  const input = parsePaymentForm(formData, today());
  if (!input) toSchool(schoolId, "aerror=invalid_input");
  const { error } = await supabase.from("school_payments").insert({ ...input, school_id: schoolId });
  if (error) toSchool(schoolId, `aerror=${await fail(supabase, "recordPayment", error)}`);
  toSchool(schoolId, "adone=payment_recorded");
}

/** Cancels a payment with a reversing entry dated today. The database voids or claws back its commission. */
export async function reverseSchoolPayment(formData: FormData): Promise<void> {
  const { supabase } = await requirePlatform();
  const schoolId = str(formData, "schoolId");
  const paymentId = str(formData, "paymentId");
  if (!UUID.test(schoolId) || !UUID.test(paymentId)) redirect("/platform/schools?error=invalid_input");
  if (formData.get("confirm") !== "yes") toSchool(schoolId, "aerror=confirm");
  const { data: original } = await supabase.from("school_payments")
    .select("id, amount_minor, currency, paid_on, reverses_payment_id").eq("id", paymentId).eq("school_id", schoolId).maybeSingle();
  if (!original || original.reverses_payment_id) toSchool(schoolId, "aerror=invalid_input");
  const paidOn = original.paid_on > today() ? original.paid_on : today();
  const { error } = await supabase.from("school_payments").insert({
    school_id: schoolId, amount_minor: -Number(original.amount_minor), currency: original.currency, paid_on: paidOn,
    reverses_payment_id: original.id,
  });
  if (error) toSchool(schoolId, `aerror=${error.code === "23505" ? "already_reversed" : await fail(supabase, "reversePayment", error)}`);
  toSchool(schoolId, "adone=payment_reversed");
}
