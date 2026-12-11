"use server";

import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/session";
import { UUID } from "@/lib/validate";
import { parsePeriod } from "@/lib/timetable";

// School admins only. school_id always comes from the domain's school; RLS checks admin + MFA switch.
async function adminCtx() {
  const ctx = await requireAccess();
  if (ctx.tenant.kind !== "school" || !ctx.roles.includes("school_admin")) redirect("/dashboard");
  return { ...ctx, tenant: ctx.tenant };
}

const text = (f: FormData, k: string, max: number) => {
  const v = String(f.get(k) ?? "").trim();
  return v.length >= 1 && v.length <= max ? v : null;
};
const optId = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "");
  return UUID.test(v) ? v : null;
};
const int = (f: FormData, k: string, min: number, max: number) => {
  const n = Number.parseInt(String(f.get(k) ?? ""), 10);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};
const num = (f: FormData, k: string) => {
  const raw = String(f.get(k) ?? "").trim();
  if (raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : undefined;
};
const date = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "");
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null;
};

function done(section: string, error: { code?: string } | null): never {
  if (!error) redirect(`/settings?ok=${section}#${section}`);
  redirect(`/settings?error=${error.code === "23505" ? "duplicate" : error.code === "23503" ? "in_use" : "forbidden"}#${section}`);
}
const bad = (section: string): never => redirect(`/settings?error=invalid_input#${section}`);

const TABLES = ["programs", "grade_levels", "subjects", "grading_levels", "grading_scales", "timetable_periods"] as const;

export async function addProgram(f: FormData): Promise<void> {
  const { supabase, tenant } = await adminCtx();
  const name = text(f, "name", 50);
  if (!name) bad("programs");
  const { error } = await supabase.from("programs").insert({ school_id: tenant.schoolId, name, sort_order: int(f, "sort_order", 0, 100) ?? 0 });
  done("programs", error);
}

export async function addGradeLevel(f: FormData): Promise<void> {
  const { supabase, tenant } = await adminCtx();
  const name = text(f, "name", 50);
  const order = int(f, "sort_order", 0, 100);
  if (!name || order === null) bad("levels");
  const { error } = await supabase.from("grade_levels").insert({ school_id: tenant.schoolId, program_id: optId(f, "programId"), name, sort_order: order });
  done("levels", error);
}

export async function addSubject(f: FormData): Promise<void> {
  const { supabase, tenant } = await adminCtx();
  const name = text(f, "name", 100);
  const code = text(f, "code", 16)?.toUpperCase().replace(/[^A-Z0-9-]/g, "") ?? "";
  if (!name || !code) bad("subjects");
  const { error } = await supabase.from("subjects").insert({ school_id: tenant.schoolId, program_id: optId(f, "programId"), name, code });
  done("subjects", error);
}

export async function addYear(f: FormData): Promise<void> {
  const { supabase, tenant } = await adminCtx();
  const name = text(f, "name", 50);
  const start = date(f, "starts_on");
  const end = date(f, "ends_on");
  if (!name || !start || !end || end <= start) bad("terms");
  const { error } = await supabase.from("academic_years").insert({ school_id: tenant.schoolId, name, starts_on: start, ends_on: end });
  done("terms", error);
}

export async function addTerm(f: FormData): Promise<void> {
  const { supabase, tenant } = await adminCtx();
  const year = optId(f, "academicYearId");
  const n = int(f, "number", 1, 6);
  const start = date(f, "starts_on");
  const end = date(f, "ends_on");
  if (!year || n === null || !start || !end || end <= start) bad("terms");
  const { error } = await supabase.from("terms").insert({ school_id: tenant.schoolId, academic_year_id: year, number: n, starts_on: start, ends_on: end });
  done("terms", error);
}

export async function addScale(f: FormData): Promise<void> {
  const { supabase, tenant } = await adminCtx();
  const name = text(f, "name", 100);
  const program = optId(f, "programId");
  if (!name || !program) bad("grading");
  const { error } = await supabase.from("grading_scales").insert({ school_id: tenant.schoolId, name, program_id: program });
  done("grading", error);
}

export async function addGradingLevel(f: FormData): Promise<void> {
  const { supabase, tenant } = await adminCtx();
  const scale = optId(f, "scaleId");
  const code = text(f, "code", 8)?.toUpperCase().replace(/[^A-Z0-9+-]/g, "") ?? "";
  const label = text(f, "label", 100);
  const order = int(f, "sort_order", 0, 50);
  const min = num(f, "min_score");
  if (!scale || !code || !label || order === null || min === undefined) bad("grading");
  const labelSo = text(f, "label_so", 100) ?? label;
  const { error } = await supabase.from("grading_levels").insert({
    school_id: tenant.schoolId, scale_id: scale, code, label_en: label, label_so: labelSo, sort_order: order, min_score: min,
  });
  done("grading", error);
}

/** Step 3.4: one lesson time of the school day (the same for every class). */
export async function addPeriod(f: FormData): Promise<void> {
  const { supabase, tenant } = await adminCtx();
  const period = parsePeriod(f);
  if (!period) bad("periods");
  const { error } = await supabase.from("timetable_periods").insert({ school_id: tenant.schoolId, ...period });
  done("periods", error);
}

/** Deletes an unused settings row. Rows in use are protected by foreign keys (shown as "in use"). */
export async function removeSetting(f: FormData): Promise<void> {
  const { supabase, tenant } = await adminCtx();
  const table = String(f.get("table") ?? "");
  const id = optId(f, "id");
  const section = String(f.get("section") ?? "programs").replace(/[^a-z]/g, "");
  if (!id || !(TABLES as readonly string[]).includes(table)) bad(section);
  const { error } = await supabase.from(table as (typeof TABLES)[number]).delete().eq("id", id).eq("school_id", tenant.schoolId);
  done(section, error);
}

const TEMPLATES = ["kenya_cbc", "madrasa"] as const;

/** Creates a whole program (grades, subjects, grading scale) from a template in one transaction. */
export async function applyTemplate(f: FormData): Promise<void> {
  const { supabase, tenant } = await adminCtx();
  const template = String(f.get("template") ?? "");
  const name = text(f, "name", 50);
  if (!name || !(TEMPLATES as readonly string[]).includes(template)) bad("templates");
  const { error } = await supabase.rpc("apply_school_template", { p_school: tenant.schoolId, p_template: template, p_program_name: name });
  done("programs", error);
}
