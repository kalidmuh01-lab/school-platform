import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { EXPORT_TABLES } from "@/lib/export";

// Platform tables (no school data of their own) and the export log itself.
const NOT_EXPORTED = new Set(["schools", "profiles", "data_exports"]);

describe("data export", () => {
  it("includes every school table created in the migrations", () => {
    const dir = path.join(process.cwd(), "supabase/migrations");
    const tables = new Set<string>();
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".sql"))) {
      for (const m of readFileSync(path.join(dir, f), "utf8").matchAll(/create table public\.([a-z_]+)/g)) tables.add(m[1]!);
    }
    const missing = [...tables].filter((t) => !NOT_EXPORTED.has(t) && !(t in EXPORT_TABLES));
    expect(missing).toEqual([]);
    expect(Object.keys(EXPORT_TABLES).filter((t) => !tables.has(t))).toEqual([]);
  });
});
