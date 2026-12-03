"use server";

import { redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { loadCard } from "@/lib/report-cards";
import { buildReportCardPdf } from "@/lib/report-pdf";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { UUID } from "@/lib/validate";

const back = (id: string, q: string) => redirect(`/report-cards/${id}?${q}`);

async function context(formData: FormData) {
  const ctx = await requireAccess();
  const id = String(formData.get("cardId") ?? "");
  if (ctx.tenant.kind !== "school" || !UUID.test(id)) redirect("/dashboard");
  return { ...ctx, tenant: ctx.tenant, id };
}

/** Teacher (own class, draft only) or admin with MFA. RLS decides; 0 rows changed = refused. */
export async function saveComment(formData: FormData): Promise<void> {
  const { supabase, tenant, id } = await context(formData);
  const comment = String(formData.get("comment") ?? "").trim();
  if (comment.length > 1000) back(id, "error=invalid_input");
  const { data } = await supabase.from("report_cards").update({ teacher_comment: comment || null })
    .eq("id", id).eq("school_id", tenant.schoolId).select("id");
  back(id, data?.length ? "done=saved" : "error=forbidden");
}

/**
 * Admin with MFA: make the PDF, store it in the school's folder and publish, all with the
 * admin's own session (storage and table policies both check the school and MFA).
 */
export async function publishCard(formData: FormData): Promise<void> {
  const { supabase, tenant, roles, id } = await context(formData);
  if (!roles.includes("school_admin")) back(id, "error=forbidden");
  const loaded = await loadCard(supabase, tenant.schoolId, id);
  if (!loaded) redirect("/dashboard");
  const { card, results, cut } = loaded;
  // R4: never publish a PDF with missing results.
  if (cut) back(id, "error=forbidden");
  const locale = tenantLocale(tenant);
  const t = getDictionary(locale).reportCards;
  const bytes = await buildReportCardPdf({
    schoolName: tenant.name,
    studentName: `${card.students?.first_name ?? ""} ${card.students?.last_name ?? ""}`.trim(),
    admissionNumber: card.students?.admission_number ?? "",
    yearName: card.terms?.academic_years?.name ?? "",
    termLabel: `${t.term} ${card.terms?.number ?? ""}`,
    title: t.title,
    labels: { subject: t.subject, assessment: t.assessment, level: t.level, comment: t.comment, published: t.statuses.published },
    rows: results.map((r) => ({
      subject: r.assessments?.subjects?.name ?? "-",
      assessment: r.assessments?.title ?? "-",
      level: r.grading_levels ? `${r.grading_levels.code} (${locale === "so" ? r.grading_levels.label_so : r.grading_levels.label_en})` : "-",
    })),
    comment: card.teacher_comment ?? "",
    publishedOn: new Date().toISOString().slice(0, 10),
  });
  const path = `${tenant.schoolId}/${card.id}.pdf`;
  const { error: upErr } = await supabase.storage.from("report-cards")
    .upload(path, bytes, { contentType: "application/pdf", upsert: true });
  if (upErr) back(id, "error=forbidden");
  const { data } = await supabase.from("report_cards").update({ status: "published", pdf_path: path })
    .eq("id", id).eq("school_id", tenant.schoolId).select("id");
  back(id, data?.length ? "done=published" : "error=forbidden");
}

export async function unpublishCard(formData: FormData): Promise<void> {
  const { supabase, tenant, roles, id } = await context(formData);
  if (!roles.includes("school_admin")) back(id, "error=forbidden");
  const { data } = await supabase.from("report_cards").update({ status: "draft" })
    .eq("id", id).eq("school_id", tenant.schoolId).select("id");
  back(id, data?.length ? "done=unpublished" : "error=forbidden");
}
