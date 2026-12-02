export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type StudentInput = {
  admission_number: string;
  first_name: string;
  last_name: string;
  date_of_birth: string | null;
  gender: "female" | "male" | null;
};

/** Validates the student form. Never accepts a school_id: the school always comes from the session. */
export function parseStudentForm(form: FormData): StudentInput | null {
  const text = (k: string, max: number) => {
    const v = String(form.get(k) ?? "").trim();
    return v.length >= 1 && v.length <= max ? v : null;
  };
  const admission = text("admission_number", 32);
  const first = text("first_name", 100);
  const last = text("last_name", 100);
  if (!admission || !first || !last) return null;
  const dobRaw = String(form.get("date_of_birth") ?? "").trim();
  if (dobRaw && !/^\d{4}-\d{2}-\d{2}$/.test(dobRaw)) return null;
  const genderRaw = String(form.get("gender") ?? "");
  const gender = genderRaw === "female" || genderRaw === "male" ? genderRaw : null;
  if (genderRaw && !gender) return null;
  return { admission_number: admission, first_name: first, last_name: last, date_of_birth: dobRaw || null, gender };
}

/** Safe text for a PostgREST ilike filter: no wildcards or filter syntax from the user. */
export function searchTerm(raw: string | undefined): string | null {
  const v = (raw ?? "").trim().slice(0, 50).replace(/[%_*,().\\]/g, " ").trim();
  return v.length >= 1 ? v : null;
}
