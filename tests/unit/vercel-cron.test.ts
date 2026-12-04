import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// CLAUDE.md 8: schools in "leaving" status are deleted 30 days later "by a scheduled job", and
// export files are removed after 7 days (R14). The job is /api/cron/school-deletion. On Vercel
// it only runs if vercel.json schedules it; Vercel then sends "Authorization: Bearer $CRON_SECRET".
const root = process.cwd();
const configPath = join(root, "vercel.json");
type Cron = { path: string; schedule: string };
const config = existsSync(configPath)
  ? (JSON.parse(readFileSync(configPath, "utf8")) as { crons?: Cron[] })
  : {};

describe("vercel.json schedules the daily deletion job", () => {
  const crons = config.crons ?? [];
  const job = crons.find((c) => c.path === "/api/cron/school-deletion");

  it("has a cron entry for /api/cron/school-deletion", () => {
    expect(job).toBeDefined();
  });

  it("runs once a day at a fixed minute and hour (Vercel Hobby allows at most daily)", () => {
    const [minute, hour, dom, month, dow] = (job?.schedule ?? "").trim().split(/\s+/);
    expect(minute).toMatch(/^\d{1,2}$/);
    expect(hour).toMatch(/^\d{1,2}$/);
    expect([dom, month, dow]).toEqual(["*", "*", "*"]);
  });

  it("points only at routes that exist and check CRON_SECRET", () => {
    for (const c of crons) {
      const file = join(root, "src", "app", ...c.path.split("/").filter(Boolean), "route.ts");
      expect(existsSync(file), c.path).toBe(true);
      expect(readFileSync(file, "utf8")).toMatch(/CRON_SECRET/);
    }
  });
});
