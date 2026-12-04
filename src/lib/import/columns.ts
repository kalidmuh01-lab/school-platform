export const STUDENT_FIELDS = ["admission_number", "first_name", "last_name", "date_of_birth", "gender"] as const;
export type StudentField = (typeof STUDENT_FIELDS)[number];
export type Mapping = Partial<Record<StudentField, number>>;

const norm = (h: string) => h.toLowerCase().replace(/[\s_.\-]+/g, " ").trim();

/**
 * Fixed English and Somali header names (Somali as in so.json and docs/translations/glossary.md).
 * No Swahili (owner decision 2026-12-03). school_id / id are never fields.
 */
const NAMES: Record<StudentField, string[]> = {
  admission_number: ["admission number", "admission no", "admission", "adm", "adm no", "adm number", "admno",
    "lambarka diiwaangelinta", "lambar diiwaangelin", "lambarka", "diiwaangelin"],
  first_name: ["first name", "firstname", "given name", "magaca hore", "magac hore", "magaca"],
  last_name: ["last name", "lastname", "surname", "family name", "magaca dambe", "magac dambe", "magaca qoyska"],
  date_of_birth: ["date of birth", "dob", "birth date", "birthdate", "taariikhda dhalashada", "taariikh dhalasho"],
  gender: ["gender", "sex", "jinsiga", "jinsi"],
};

/** Maps file headers to student fields (index of the first matching column). Unknown headers are ignored. */
export function guessColumns(headers: string[]): Mapping {
  const out: Mapping = {};
  headers.forEach((h, i) => {
    const n = norm(h);
    for (const f of STUDENT_FIELDS) {
      if (out[f] === undefined && NAMES[f].includes(n)) {
        out[f] = i;
        break;
      }
    }
  });
  return out;
}
