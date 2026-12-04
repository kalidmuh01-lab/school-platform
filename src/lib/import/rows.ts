import type { StudentInput } from "@/lib/validate";
import { STUDENT_FIELDS, type Mapping } from "@/lib/import/columns";

export type RowError = { row: number; reason: string };

/** Removes leading formula characters (= + - @) and tabs, and outer spaces. */
export function cleanCell(v: string | undefined): string {
  return String(v ?? "").replace(/\t/g, " ").trim().replace(/^[=+\-@\s]+/, "").trim();
}

function validDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const GENDER: Record<string, "female" | "male"> = {
  // English and Somali (dheddig/lab as in so.json; gabar = girl, wiil = boy). No Swahili.
  female: "female", f: "female", girl: "female", dheddig: "female", gabar: "female",
  male: "male", m: "male", boy: "male", lab: "male", wiil: "male",
};

/**
 * Checks file rows with the same limits as the student form (validate.ts).
 * Row numbers are file rows: the header is row 1, the first data row is row 2.
 * Only the five student fields are returned; school_id always comes from the domain.
 */
export function checkStudentRows(rows: string[][], mapping: Mapping): { ok: StudentInput[]; errors: RowError[] } {
  if (mapping.admission_number === undefined || mapping.first_name === undefined || mapping.last_name === undefined) {
    throw new Error("import.errMapping");
  }
  const ok: StudentInput[] = [];
  const errors: RowError[] = [];
  const seen = new Set<string>();
  rows.forEach((r, i) => {
    const row = i + 2;
    const get = (f: (typeof STUDENT_FIELDS)[number]) => (mapping[f] === undefined ? "" : cleanCell(r[mapping[f]!]));
    const adm = get("admission_number");
    const first = get("first_name");
    const last = get("last_name");
    const dob = get("date_of_birth");
    const g = get("gender").toLowerCase();
    if (!adm || !first || !last) return errors.push({ row, reason: "import.rowRequired" });
    if (adm.length > 32 || first.length > 100 || last.length > 100) return errors.push({ row, reason: "import.rowTooLong" });
    if (dob && !validDate(dob)) return errors.push({ row, reason: "import.rowDate" });
    const gender = g ? GENDER[g] : null;
    if (g && !gender) return errors.push({ row, reason: "import.rowGender" });
    const key = adm.toLowerCase();
    if (seen.has(key)) return errors.push({ row, reason: "import.rowDuplicate" });
    seen.add(key);
    ok.push({ admission_number: adm, first_name: first, last_name: last, date_of_birth: dob || null, gender: gender ?? null });
  });
  return { ok, errors };
}
