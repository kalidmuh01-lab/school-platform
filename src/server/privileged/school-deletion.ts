import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { timingSafeEqual } from "node:crypto";
import { supabasePublicEnv } from "@/lib/env";

/** Buckets whose objects live under `{school_id}/`. */
export const SCHOOL_BUCKETS = ["report-cards", "exports"] as const;
const PAGE = 1000;
const REMOVE_BATCH = 100;

export type SchoolDeletionReport = {
  purged: string[];
  failed: { schoolId: string; step: "files" | "database"; message: string }[];
  filesRemoved: number;
  /** R16: error_log rows older than 30 days removed in this run (null = the purge failed). */
  errorLogPurged: number | null;
  /** R14: exports older than 7 days whose file was removed and row marked expired. */
  exportsExpired: number;
  /** R14: exports that could not be expired this run (retried next run). */
  exportsFailed: number;
};

export type ExportExpiryReport = { expired: number; failed: { exportId: string; message: string }[] };

/**
 * R14: removes the zip of every export older than 7 days, then marks the row expired.
 * File first: if the file cannot be removed the row stays and the next run retries.
 */
export async function expireOldExports(client: SupabaseClient): Promise<ExportExpiryReport> {
  const out: ExportExpiryReport = { expired: 0, failed: [] };
  const { data, error } = await client.rpc("exports_due_expiry");
  if (error) throw new Error(`exports_due_expiry: ${error.message}`);
  for (const row of (data ?? []) as { id: string; school_id: string; file_path: string }[]) {
    if (row.file_path !== `${row.school_id}/${row.id}.zip` || !/^[0-9a-f-]{36}$/i.test(row.school_id)) {
      out.failed.push({ exportId: row.id, message: "unexpected file path" });
      continue;
    }
    const { error: rmError } = await client.storage.from("exports").remove([row.file_path]);
    if (rmError) {
      out.failed.push({ exportId: row.id, message: `remove: ${rmError.message}` });
      continue;
    }
    const { data: ok, error: expError } = await client.rpc("expire_export", { p_id: row.id });
    if (expError || ok !== true) out.failed.push({ exportId: row.id, message: expError?.message ?? "not due" });
    else out.expired += 1;
  }
  return out;
}

/** Constant-time check of `Authorization: Bearer <CRON_SECRET>`. No secret set = always refused. */
export function cronAuthorized(header: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 32 || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Every object path under `prefix` (recursive, paged). */
async function listAll(client: SupabaseClient, bucket: string, prefix: string): Promise<string[]> {
  const out: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await client.storage.from(bucket).list(prefix, { limit: PAGE, offset });
    if (error) throw new Error(`list ${bucket}/${prefix}: ${error.message}`);
    for (const item of data ?? []) {
      const path = `${prefix}/${item.name}`;
      // Folders have no id in Supabase Storage listings.
      if (item.id) out.push(path);
      else out.push(...(await listAll(client, bucket, path)));
    }
    if (!data || data.length < PAGE) return out;
  }
}

/** Removes every file of one school. Throws on the first error, so the school row is kept. */
export async function removeSchoolFiles(client: SupabaseClient, schoolId: string): Promise<number> {
  if (!/^[0-9a-f-]{36}$/i.test(schoolId)) throw new Error("invalid school id");
  let removed = 0;
  for (const bucket of SCHOOL_BUCKETS) {
    const paths = await listAll(client, bucket, schoolId);
    for (let i = 0; i < paths.length; i += REMOVE_BATCH) {
      const { error } = await client.storage.from(bucket).remove(paths.slice(i, i + REMOVE_BATCH));
      if (error) throw new Error(`remove ${bucket}: ${error.message}`);
      removed += Math.min(REMOVE_BATCH, paths.length - i);
    }
  }
  return removed;
}

/**
 * The 30-day deletion job. For each due school: files first, then the database row
 * (every table cascades from schools). A school whose files could not be removed is
 * not deleted, so no files are left without an owner; the next run tries again.
 */
export async function runSchoolDeletion(client: SupabaseClient): Promise<SchoolDeletionReport> {
  const report: SchoolDeletionReport = { purged: [], failed: [], filesRemoved: 0, errorLogPurged: null, exportsExpired: 0, exportsFailed: 0 };
  const { data: due, error } = await client.rpc("school_deletion_due");
  if (error) throw new Error(`school_deletion_due: ${error.message}`);
  for (const row of (due ?? []) as { school_id: string }[]) {
    try {
      report.filesRemoved += await removeSchoolFiles(client, row.school_id);
    } catch (e) {
      report.failed.push({ schoolId: row.school_id, step: "files", message: (e as Error).message });
      continue;
    }
    const { data: ok, error: purgeError } = await client.rpc("purge_school", { p_school: row.school_id });
    if (purgeError || ok !== true) {
      report.failed.push({ schoolId: row.school_id, step: "database", message: purgeError?.message ?? "not due" });
    } else {
      report.purged.push(row.school_id);
    }
  }
  // R14: exports older than 7 days. A failure here does not undo the school deletions.
  try {
    const exp = await expireOldExports(client);
    report.exportsExpired = exp.expired;
    report.exportsFailed = exp.failed.length;
  } catch {
    report.exportsFailed = -1;
  }
  // R16: keep the error log short (30 days). A failure here does not undo the school deletions.
  const { data: n, error: purgeErr } = await client.rpc("purge_old_errors");
  report.errorLogPurged = purgeErr ? null : Number(n ?? 0);
  return report;
}

/** Entry point for the scheduled route. Service role client only lives here. */
export async function runScheduledSchoolDeletion(): Promise<SchoolDeletionReport> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  const client = createSupabaseClient(supabasePublicEnv().url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return runSchoolDeletion(client);
}
