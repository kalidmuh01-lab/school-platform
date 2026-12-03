import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Small load test (owner step 6): CI-only, local database, fake data.
const ci = readFileSync(".github/workflows/ci.yml", "utf8");
const seed = readFileSync("supabase/load/seed.sql", "utf8");
const explain = readFileSync("supabase/load/explain.sql", "utf8");

describe("load test wiring", () => {
  it("runs in CI and blocks merge when it fails", () => {
    expect(ci).toMatch(/\n  load:\n/);
    expect(ci).toContain("supabase/load/seed.sql");
    expect(ci).toContain("supabase/load/explain.sql");
    expect(ci).toMatch(/needs: \[[^\]]*\bload\b[^\]]*\]/);
    expect(ci).toContain('needs.load.result }}" = success');
  });

  it("uses only the local CI database (no remote host, no keys)", () => {
    for (const sql of [seed, explain]) {
      expect(sql).not.toMatch(/supabase\.co|https?:\/\/|postgres(ql)?:\/\//i);
      expect(sql).not.toMatch(new RegExp(["service", "role"].join("_") + "|sk_|eyJ"));
    }
    const loadJob = ci.slice(ci.indexOf("\n  load:\n"), ci.indexOf("\n  ci-ok:"));
    expect(loadJob).toContain("supabase status -o json");
    expect(loadJob).not.toMatch(/secrets\./);
  });

  it("seeds the agreed small size: 50 schools x 1,000 students", () => {
    expect(seed).toMatch(/generate_series\(1, 50\)/);
    expect(seed).toMatch(/generate_series\(1, 1000\)/);
    expect(seed).toContain("example.test");
  });

  it("checks the hot queries for seq scans, time and RLS row counts", () => {
    for (const name of ["student list", "class page", "attendance one day", "other school invisible", "sees only own class"]) {
      expect(explain).toContain(name);
    }
    expect(explain).toMatch(/Seq Scan on \(students\|enrollments\|attendance_records\)/);
    expect(explain).toContain("explain (analyze");
  });
});
