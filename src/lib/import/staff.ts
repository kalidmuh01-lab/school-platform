import { cleanCell, type RowError } from "@/lib/import/rows";

/** Import PR B: teachers and parents become invitations via the existing inviteMember. */
export const STAFF_FIELDS = ["email", "role", "full_name", "children"] as const;
export type StaffField = (typeof STAFF_FIELDS)[number];
export type StaffMapping = Partial<Record<StaffField, number>>;
export type StaffInput = { email: string; role: "teacher" | "parent"; full_name: string; children: string[] };

/** Email sending limits: never more than this many invitations per import. */
export const MAX_INVITES = 200;

const ROLE: Record<string, "teacher" | "parent"> = {
  // English and Somali (glossary: macallin, waalid). No Swahili.
  teacher: "teacher", macallin: "teacher", macallimad: "teacher", macallinka: "teacher",
  parent: "parent", guardian: "parent", waalid: "parent", waalidka: "parent", waalidiin: "parent",
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function checkStaffRows(rows: string[][], mapping: StaffMapping): { ok: StaffInput[]; errors: RowError[] } {
  if (mapping.email === undefined || mapping.role === undefined || mapping.full_name === undefined) {
    throw new Error("import.staffErrMapping");
  }
  if (rows.length > MAX_INVITES) throw new Error("import.errTooManyInvites");
  const ok: StaffInput[] = [];
  const errors: RowError[] = [];
  const seen = new Set<string>();
  rows.forEach((r, i) => {
    const row = i + 2;
    const get = (f: StaffField) => (mapping[f] === undefined ? "" : cleanCell(r[mapping[f]!]));
    const email = get("email").toLowerCase();
    const roleRaw = get("role").toLowerCase();
    const name = get("full_name");
    const children = get("children").split(";").map((c) => cleanCell(c)).filter(Boolean);
    if (!email || !roleRaw || !name) return errors.push({ row, reason: "import.staffRowRequired" });
    const role = ROLE[roleRaw];
    if (!role) return errors.push({ row, reason: "import.rowRole" });
    if (email.length > 254 || !EMAIL.test(email)) return errors.push({ row, reason: "import.rowEmail" });
    if (name.length > 100 || children.some((c) => c.length > 32)) return errors.push({ row, reason: "import.rowTooLong" });
    if (role === "teacher" && children.length) return errors.push({ row, reason: "import.rowChildrenTeacher" });
    if (seen.has(email)) return errors.push({ row, reason: "import.staffRowDuplicate" });
    seen.add(email);
    ok.push({ email, role, full_name: name, children });
  });
  return { ok, errors };
}

const norm = (h: string) => h.toLowerCase().replace(/[\s_.\-]+/g, " ").trim();
const NAMES: Record<StaffField, string[]> = {
  email: ["email", "e mail", "email address", "iimaylka", "iimayl"],
  role: ["role", "type", "doorka", "door"],
  full_name: ["full name", "name", "fullname", "magaca buuxa", "magaca oo buuxa", "magaca"],
  children: ["children", "child", "admission numbers", "carruurta", "ilmaha", "ilmo"],
};

/** Maps file headers to staff fields (first matching column). Unknown headers are ignored. */
export function guessStaffColumns(headers: string[]): StaffMapping {
  const out: StaffMapping = {};
  headers.forEach((h, i) => {
    const n = norm(h);
    for (const f of STAFF_FIELDS) {
      if (out[f] === undefined && NAMES[f].includes(n)) { out[f] = i; break; }
    }
  });
  return out;
}
