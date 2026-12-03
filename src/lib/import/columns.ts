export const STUDENT_FIELDS = ["admission_number", "first_name", "last_name", "date_of_birth", "gender"] as const;
export type StudentField = (typeof STUDENT_FIELDS)[number];
export type Mapping = Partial<Record<StudentField, number>>;

const norm = (h: string) => h.toLowerCase().replace(/[\s_.\-]+/g, " ").trim();

/** Fixed English and Swahili header names. school_id / id are never fields. */
const NAMES: Record<StudentField, string[]> = {
  admission_number: ["admission number", "admission no", "admission", "adm", "adm no", "adm number", "admno",
    "namba ya usajili", "nambari ya usajili", "usajili"],
  first_name: ["first name", "firstname", "given name", "jina la kwanza", "jina"],
  last_name: ["last name", "lastname", "surname", "family name", "jina la ukoo", "jina la mwisho"],
  date_of_birth: ["date of birth", "dob", "birth date", "birthdate", "tarehe ya kuzaliwa"],
  gender: ["gender", "sex", "jinsia"],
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
