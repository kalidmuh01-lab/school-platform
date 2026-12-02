import type { createClient } from "@/lib/supabase/server";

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
