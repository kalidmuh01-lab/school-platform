import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { EXPORT_TABLES } from "@/lib/export";

// Platform tables (no school data of their own) and the export log itself.
// error_log is internal (super admin only, cleaned messages), not school data to hand over.
// Affiliate program tables are the platform's own business records (who brought the school, what
// it paid, commissions): super admin only, the school cannot read them, so they are not handed over.
const NOT_EXPORTED = new Set([
  "schools", "profiles", "data_exports", "error_log",
  "affiliates", "school_referrals", "school_payments", "affiliate_commissions",
  // Affiliate portal: applications and school leads have no school_id. They are sales records
  // about prospects, owned by the platform and the affiliate, not a school's data.
  "affiliate_applications", "affiliate_school_leads",
]);

function migrations(): string[] {
  const dir = path.join(process.cwd(), "supabase/migrations");
  return readdirSync(dir).filter((n) => n.endsWith(".sql")).sort().map((f) => readFileSync(path.join(dir, f), "utf8"));
}

describe("data export", () => {
  it("includes every school table created in the migrations", () => {
    const tables = new Set<string>();
    for (const sql of migrations()) {
      for (const m of sql.matchAll(/create table public\.([a-z_]+)/g)) tables.add(m[1]!);
    }
    const missing = [...tables].filter((t) => !NOT_EXPORTED.has(t) && !(t in EXPORT_TABLES));
    expect(missing).toEqual([]);
    expect(Object.keys(EXPORT_TABLES).filter((t) => !tables.has(t))).toEqual([]);
  });

  it("includes every column added later with alter table ... add column", () => {
    const missing: string[] = [];
    for (const sql of migrations()) {
      for (const m of sql.matchAll(/alter table public\.([a-z_]+) add column ([a-z_]+)/g)) {
        const [, table, column] = m;
        if (NOT_EXPORTED.has(table!)) continue;
        if (!EXPORT_TABLES[table!]?.includes(column!)) missing.push(`${table}.${column}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
