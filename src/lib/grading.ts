import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;
export type Level = { id: string; code: string; label_en: string; label_so: string; sort_order: number; min_score: number | null };

/** The level whose lowest score is the highest one at or below the score. Null if none fits. */
export function levelForScore(levels: readonly Level[], score: number): Level | null {
  let best: Level | null = null;
  for (const l of levels) {
    if (l.min_score === null || l.min_score > score) continue;
    if (!best || l.min_score > (best.min_score ?? -1)) best = l;
  }
  return best;
}

/** Program of a class (through its grade level), or null for whole-school classes. RLS applies. */
export async function classProgram(supabase: Client, classId: string): Promise<string | null> {
  const { data } = await supabase.from("classes").select("grade_levels(program_id)").eq("id", classId).maybeSingle();
  const gl = data?.grade_levels as { program_id: string | null } | { program_id: string | null }[] | null | undefined;
  const one = Array.isArray(gl) ? gl[0] : gl;
  return one?.program_id ?? null;
}

/** Levels of the class's program scale, else the school's default scale. */
export async function levelsForClass(supabase: Client, schoolId: string, classId: string): Promise<Level[]> {
  const program = await classProgram(supabase, classId);
  let scaleId: string | null = null;
  if (program) {
    const { data } = await supabase.from("grading_scales").select("id").eq("school_id", schoolId).eq("program_id", program).maybeSingle();
    scaleId = data?.id ?? null;
  }
  if (!scaleId) {
    const { data } = await supabase.from("grading_scales").select("id").eq("school_id", schoolId).eq("is_default", true).limit(1).maybeSingle();
    scaleId = data?.id ?? null;
  }
  if (!scaleId) return [];
  const { data: levels } = await supabase.from("grading_levels")
    .select("id, code, label_en, label_so, sort_order, min_score").eq("scale_id", scaleId).order("sort_order");
  return (levels ?? []).map((l) => ({ ...l, min_score: l.min_score === null ? null : Number(l.min_score) }));
}
