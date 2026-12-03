import type { SupabaseClient } from "@supabase/supabase-js";
import type { StudentInput } from "@/lib/validate";
import type { Mapping } from "@/lib/import/columns";

export const BATCH = 500;

export type SaveResult = {
  created: number;
  updated: number;
  savedRows: number;
  /** Index (in the checked rows) of the first row that was not saved, or null when all were saved. */
  failedFrom: number | null;
  error: string | null;
};

/**
 * Saves checked students with the admin's own session (RLS decides), in batches of 500.
 * school_id is always the domain's school. Existing students not in the file are never touched.
 * Stops at the first failing batch; never retries silently.
 * R12: date_of_birth and gender are sent only when mapped, so a re-import without them keeps existing values.
 * Every row of one import has the same keys.
 */
export async function saveStudents(supabase: SupabaseClient, schoolId: string, rows: StudentInput[], mapping: Mapping): Promise<SaveResult> {
  const withDob = mapping.date_of_birth !== undefined;
  const withGender = mapping.gender !== undefined;
  const res: SaveResult = { created: 0, updated: 0, savedRows: 0, failedFrom: null, error: null };
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    const adms = batch.map((r) => r.admission_number);
    const { data: found, error: readErr } = await supabase
      .from("students").select("admission_number").eq("school_id", schoolId).in("admission_number", adms);
    if (readErr) return { ...res, failedFrom: i, error: "import.errSave" };
    const known = new Set((found ?? []).map((f: { admission_number: string }) => f.admission_number));
    const payload = batch.map((r) => ({
      school_id: schoolId,
      admission_number: r.admission_number,
      first_name: r.first_name,
      last_name: r.last_name,
      ...(withDob ? { date_of_birth: r.date_of_birth } : {}),
      ...(withGender ? { gender: r.gender } : {}),
    }));
    const { error } = await supabase.from("students").upsert(payload, { onConflict: "school_id,admission_number" });
    if (error) return { ...res, failedFrom: i, error: "import.errSave" };
    const upd = adms.filter((a) => known.has(a)).length;
    res.updated += upd;
    res.created += batch.length - upd;
    res.savedRows += batch.length;
  }
  return res;
}
