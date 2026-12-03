"use server";

import { notFound } from "next/navigation";
import { requireAccess } from "@/lib/session";
import { parseUpload } from "@/lib/import/parse";
import { guessColumns, STUDENT_FIELDS, type Mapping } from "@/lib/import/columns";
import { checkStudentRows, type RowError } from "@/lib/import/rows";
import { saveStudents, type SaveResult } from "@/lib/import/save";
import type { StudentInput } from "@/lib/validate";

export type ImportState = {
  step: "upload" | "map" | "preview" | "result";
  error?: string;
  headers?: string[];
  mapping?: Mapping;
  preview?: { valid: number; errors: RowError[]; sample: StudentInput[] };
  result?: SaveResult & { failed: number; errors: RowError[] };
};

async function requireSchoolAdmin() {
  const ctx = await requireAccess();
  if (ctx.tenant.kind !== "school" || !ctx.roles.includes("school_admin")) notFound();
  return { ...ctx, tenant: ctx.tenant };
}

function readMapping(form: FormData, columns: number): Mapping {
  const out: Mapping = {};
  for (const f of STUDENT_FIELDS) {
    const v = String(form.get(`map_${f}`) ?? "");
    const n = Number(v);
    if (v !== "" && Number.isInteger(n) && n >= 0 && n < columns) out[f] = n;
  }
  return out;
}

const hasRequired = (m: Mapping) =>
  m.admission_number !== undefined && m.first_name !== undefined && m.last_name !== undefined;

/** Parses and checks the file. Nothing is stored: the file is sent again on confirm. */
export async function previewImport(formData: FormData): Promise<ImportState> {
  await requireSchoolAdmin();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { step: "upload", error: "import.errEmpty" };
  const parsed = await parseUpload(file);
  if (!parsed.ok) return { step: "upload", error: parsed.error };
  const { headers, rows } = parsed;
  if (formData.get("mapped") !== "1") return { step: "map", headers, mapping: guessColumns(headers) };
  const mapping = readMapping(formData, headers.length);
  if (!hasRequired(mapping)) return { step: "map", headers, mapping, error: "import.errMapping" };
  const { ok, errors } = checkStudentRows(rows, mapping);
  return { step: "preview", headers, mapping, preview: { valid: ok.length, errors: errors.slice(0, 200), sample: ok.slice(0, 5) } };
}

/** Parses and checks the file again, then saves with the admin's own session (RLS decides). */
export async function confirmImport(formData: FormData): Promise<ImportState> {
  const { supabase, tenant } = await requireSchoolAdmin();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { step: "upload", error: "import.errEmpty" };
  const parsed = await parseUpload(file);
  if (!parsed.ok) return { step: "upload", error: parsed.error };
  const mapping = readMapping(formData, parsed.headers.length);
  if (!hasRequired(mapping)) return { step: "map", headers: parsed.headers, mapping, error: "import.errMapping" };
  const { ok, errors } = checkStudentRows(parsed.rows, mapping);
  const saved = await saveStudents(supabase, tenant.schoolId, ok, mapping);
  const failed = errors.length + (ok.length - saved.savedRows);
  const { error: logErr } = await supabase.rpc("log_import", {
    p_school: tenant.schoolId, p_kind: "students", p_created: saved.created, p_updated: saved.updated, p_failed: failed,
  });
  return {
    step: "result",
    error: saved.error ?? (logErr ? "import.errAudit" : undefined),
    result: { ...saved, failed, errors: errors.slice(0, 200) },
  };
}

/** One entry point for the page's form: the button decides the step. */
export async function importStep(_prev: ImportState, formData: FormData): Promise<ImportState> {
  return formData.get("intent") === "confirm" ? confirmImport(formData) : previewImport(formData);
}
