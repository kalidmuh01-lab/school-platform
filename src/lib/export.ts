import { zipSync, strToU8 } from "fflate";
import { toCsv } from "@/lib/csv";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Every school table in the export, with its columns. Read with the admin's own session (RLS). */
export const EXPORT_TABLES: Record<string, string[]> = {
  school_domains: ["id", "hostname", "kind", "verified_at", "created_at"],
  memberships: ["id", "user_id", "role", "status", "created_at"],
  students: ["id", "admission_number", "first_name", "last_name", "date_of_birth", "gender", "status", "created_at"],
  student_guardians: ["id", "student_id", "parent_membership_id", "relationship"],
  programs: ["id", "name", "sort_order", "created_at"],
  academic_years: ["id", "name", "starts_on", "ends_on", "status"],
  terms: ["id", "academic_year_id", "number", "starts_on", "ends_on"],
  grade_levels: ["id", "program_id", "name", "sort_order"],
  subjects: ["id", "program_id", "name", "code"],
  classes: ["id", "academic_year_id", "grade_level_id", "name"],
  teacher_assignments: ["id", "membership_id", "class_id", "subject_id", "access"],
  enrollments: ["id", "student_id", "class_id", "academic_year_id", "program_id"],
  timetable_periods: ["id", "name", "starts_at", "ends_at", "sort_order"],
  timetable_entries: ["id", "class_id", "term_id", "weekday", "period_id", "subject_id", "teacher_membership_id", "room"],
  attendance_records: ["id", "student_id", "class_id", "date", "status", "note", "recorded_by"],
  grading_scales: ["id", "program_id", "name", "is_default"],
  grading_levels: ["id", "scale_id", "code", "label_en", "label_sw", "sort_order", "min_score"],
  assessments: ["id", "class_id", "subject_id", "term_id", "title", "date"],
  assessment_results: ["id", "assessment_id", "student_id", "grading_level_id", "score", "comment", "entered_by"],
  report_cards: ["id", "student_id", "term_id", "status", "teacher_comment", "published_at", "pdf_path"],
  audit_log: ["id", "actor_user_id", "action", "table_name", "record_id", "details", "created_at"],
};

const PAGE = 1000;

async function readAll(supabase: Client, table: string, columns: string[], schoolId: string) {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select(columns.join(","))
      .eq("school_id", schoolId).order("id").range(from, from + PAGE - 1);
    if (error) throw new Error(`export ${table}: ${error.code}`);
    rows.push(...((data ?? []) as unknown as Record<string, unknown>[]));
    if (!data || data.length < PAGE) return rows;
  }
}

/** Builds the zip: one CSV per table and every report card PDF under report-cards/. */
export async function buildSchoolExport(supabase: Client, schoolId: string): Promise<Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  for (const [table, columns] of Object.entries(EXPORT_TABLES)) {
    const rows = await readAll(supabase, table, columns, schoolId);
    files[`${table}.csv`] = strToU8(toCsv(columns, rows));
    if (table === "report_cards") {
      for (const r of rows) {
        const path = typeof r.pdf_path === "string" ? r.pdf_path : null;
        if (!path) continue;
        const { data } = await supabase.storage.from("report-cards").download(path);
        if (data) files[`report-cards/${String(r.id)}.pdf`] = new Uint8Array(await data.arrayBuffer());
      }
    }
  }
  files["README.txt"] = strToU8("School data export. One CSV file per table (UTF-8, comma separated). Report card PDFs in report-cards/.\r\n");
  return zipSync(files, { level: 6 });
}
