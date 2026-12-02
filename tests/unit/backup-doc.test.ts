import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// CLAUDE.md 8: "Document the restore steps and test a restore once before launch."
// This test keeps docs/backup-restore.md in step with the code: every storage
// bucket and every env variable must be named there, so a new bucket or secret
// cannot be forgotten in the restore runbook.
const root = process.cwd();
const docPath = join(root, "docs", "backup-restore.md");
const doc = existsSync(docPath) ? readFileSync(docPath, "utf8") : "";

const migDir = join(root, "supabase", "migrations");
const buckets = new Set<string>();
for (const f of readdirSync(migDir).filter((n) => n.endsWith(".sql"))) {
  const sql = readFileSync(join(migDir, f), "utf8");
  for (const m of sql.matchAll(/insert into storage\.buckets[^;]*?values\s*\(\s*'([^']+)'/gi)) {
    buckets.add(m[1]!);
  }
}

const envVars = readFileSync(join(root, ".env.example"), "utf8")
  .split("\n")
  .map((l) => l.match(/^([A-Z0-9_]+)=/)?.[1])
  .filter((v): v is string => Boolean(v));

describe("docs/backup-restore.md", () => {
  it("exists", () => { expect(doc.length).toBeGreaterThan(0); });

  it("has the required sections", () => {
    for (const h of ["## What is backed up", "## Restore the database", "## Restore storage files",
      "## After a restore", "## Restore drill", "## Drill log"]) {
      expect(doc).toContain(h);
    }
  });

  it("finds buckets in the migrations", () => { expect(buckets.size).toBeGreaterThan(0); });
  for (const b of buckets) {
    it(`names bucket ${b}`, () => { expect(doc).toContain(`\`${b}\``); });
  }

  for (const v of envVars) {
    it(`names env variable ${v}`, () => { expect(doc).toContain(`\`${v}\``); });
  }

  it("warns that a restore can bring back purged schools", () => {
    expect(doc).toMatch(/school_purged/);
  });

  it("contains no secret-looking values", () => {
    expect(doc).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}/); // JWT
    expect(doc).not.toMatch(/sbp_[A-Za-z0-9]{20,}/); // Supabase access token
    expect(doc).not.toMatch(/postgres(ql)?:\/\/[^\s`<]*:[^\s`<@]+@/); // URL with password
  });
});
