"use server";

import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { rootDomain } from "@/lib/env";
import { schoolInviteRedirect } from "@/lib/platform";
import { requireAccess } from "@/lib/session";
import { parseUpload } from "@/lib/import/parse";
import { checkStaffRows, guessStaffColumns, STAFF_FIELDS, type StaffInput, type StaffMapping } from "@/lib/import/staff";
import { saveStaff, type StaffResult } from "@/lib/import/staff-save";
import { cleanCell, type RowError } from "@/lib/import/rows";
import { inviteMember } from "@/server/privileged/invite";
import { logError } from "@/lib/error-log";

export type StaffState = {
  step: "upload" | "map" | "preview" | "result";
  error?: string;
  headers?: string[];
  mapping?: StaffMapping;
  preview?: { valid: number; errors: RowError[]; sample: StaffInput[] };
  result?: StaffResult & { failed: number; rowErrors: RowError[] };
};

async function requireSchoolAdmin() {
  const ctx = await requireAccess();
  if (ctx.tenant.kind !== "school" || !ctx.roles.includes("school_admin")) notFound();
  return { ...ctx, tenant: ctx.tenant };
}

function readMapping(form: FormData, columns: number): StaffMapping {
  const out: StaffMapping = {};
  for (const f of STAFF_FIELDS) {
    const v = String(form.get(`map_${f}`) ?? "");
    const n = Number(v);
    if (v !== "" && Number.isInteger(n) && n >= 0 && n < columns) out[f] = n;
  }
  return out;
}

const hasRequired = (m: StaffMapping) => m.email !== undefined && m.role !== undefined && m.full_name !== undefined;

function check(rows: string[][], mapping: StaffMapping) {
  try {
    return { ...checkStaffRows(rows, mapping), error: undefined };
  } catch (e) {
    return { ok: [], errors: [], error: e instanceof Error ? e.message : "import.errRead" };
  }
}

async function read(formData: FormData) {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false as const, error: "import.errEmpty" };
  return parseUpload(file);
}

export async function staffStep(_prev: StaffState, formData: FormData): Promise<StaffState> {
  const { supabase, tenant } = await requireSchoolAdmin();
  const parsed = await read(formData);
  if (!parsed.ok) return { step: "upload", error: parsed.error };
  const { headers: cols, rows } = parsed;
  if (formData.get("mapped") !== "1") return { step: "map", headers: cols, mapping: guessStaffColumns(cols) };
  const mapping = readMapping(formData, cols.length);
  if (!hasRequired(mapping)) return { step: "map", headers: cols, mapping, error: "import.staffErrMapping" };
  const c = check(rows, mapping);
  if (c.error) return { step: "map", headers: cols, mapping, error: c.error };
  if (formData.get("intent") !== "confirm") {
    return { step: "preview", headers: cols, mapping, preview: { valid: c.ok.length, errors: c.errors.slice(0, 200), sample: c.ok.slice(0, 5) } };
  }

  // Fix 5: the invite link goes to this school's own sub-domain, built from its slug (same as /members).
  const redirectTo = schoolInviteRedirect(tenant.slug, rootDomain(), (await headers()).get("host") ?? "");
  let saved: StaffResult;
  try {
    saved = await saveStaff(supabase, tenant.schoolId, c.ok, (input) => inviteMember(supabase, input), redirectTo);
  } catch (e) {
    await logError(supabase, "action:import.staff-save", e, tenant.schoolId);
    return { step: "preview", headers: cols, mapping, error: e instanceof Error ? e.message : "import.errSave" };
  }
  // Saved-row errors carry the index in c.ok; show them with the file's row number like the checks.
  const fileRow = new Map(c.ok.map((r, i) => [i, rows.findIndex((x) => cleanCell(x[mapping.email!]).toLowerCase() === r.email) + 2]));
  const rowErrors: RowError[] = [
    ...c.errors,
    ...saved.errors.map((e) => ({ row: fileRow.get(e.index) ?? 0, reason: e.reason })),
  ];
  const failed = c.errors.length + (c.ok.length - saved.invited - saved.alreadyInvited);
  const { error: logErr } = await supabase.rpc("log_import", {
    p_school: tenant.schoolId, p_kind: "staff", p_created: saved.invited, p_updated: saved.alreadyInvited, p_failed: failed,
  });
  return { step: "result", error: logErr ? "import.errAudit" : undefined, result: { ...saved, failed, rowErrors: rowErrors.slice(0, 200) } };
}
