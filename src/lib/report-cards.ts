import type { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/paging";

type Client = Awaited<ReturnType<typeof createClient>>;

export type CardSummary = { id: string; status: "draft" | "published"; yearName: string; termNumber: number };

type CardRow = {
  id: string; status: "draft" | "published";
  terms: { number: number; academic_years: { name: string } | null } | null;
};

/** Report cards of one student that this user may see (RLS: parents only get published ones). */
export async function cardsForStudent(supabase: Client, schoolId: string, studentId: string): Promise<CardSummary[]> {
  const { data } = await supabase.from("report_cards")
    .select("id, status, terms(number, academic_years(name))")
    .eq("school_id", schoolId).eq("student_id", studentId)
    .order("created_at", { ascending: false }).limit(50);
  return ((data ?? []) as unknown as CardRow[]).map((r) => ({
    id: r.id, status: r.status, yearName: r.terms?.academic_years?.name ?? "-", termNumber: r.terms?.number ?? 0,
  }));
}

export type Card = {
  id: string; student_id: string; term_id: string; status: "draft" | "published";
  teacher_comment: string | null; published_at: string | null; pdf_path: string | null;
  students: { first_name: string; last_name: string; admission_number: string } | null;
  terms: { number: number; academic_years: { name: string } | null } | null;
};
export type CardResult = {
  id: string; score: number | null; comment: string | null;
  assessments: { title: string; subjects: { name: string } | null } | null;
  grading_levels: { code: string; label_en: string; label_sw: string; sort_order: number } | null;
};

/** A card and its term's results, read with the user's own session (RLS decides). */
export async function loadCard(supabase: Client, schoolId: string, id: string) {
  const { data } = await supabase.from("report_cards")
    .select("id, student_id, term_id, status, teacher_comment, published_at, pdf_path, students(first_name, last_name, admission_number), terms(number, academic_years(name))")
    .eq("id", id).eq("school_id", schoolId).maybeSingle();
  const card = data as unknown as Card | null;
  if (!card) return null;
  // R4: a report card must never drop results silently: read every page, report a cut.
  const { rows, cut } = await fetchAll((from, to) => supabase.from("assessment_results")
    .select("id, score, comment, assessments!inner(title, term_id, subjects(name)), grading_levels(code, label_en, label_sw, sort_order)")
    .eq("school_id", schoolId).eq("student_id", card.student_id).eq("assessments.term_id", card.term_id)
    .order("id").range(from, to));
  return { card, results: rows as unknown as CardResult[], cut };
}

