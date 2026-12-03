import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cronAuthorized, removeSchoolFiles, runSchoolDeletion } from "@/server/privileged/school-deletion";

const A = "5c000000-0000-0000-0000-000000000005";
const B = "5c000000-0000-0000-0000-000000000004";

type Files = Record<string, Record<string, string[]>>; // bucket -> folder -> entries ("x/" = folder)
function fake(files: Files, opts: { due?: string[]; failRemove?: string; purgeError?: boolean } = {}) {
  const removed: string[] = [];
  const purged: string[] = [];
  const client = {
    rpc: vi.fn(async (fn: string, args?: { p_school: string }) => {
      if (fn === "purge_old_errors") return { data: 3, error: null };
      if (fn === "school_deletion_due") return { data: (opts.due ?? []).map((id) => ({ school_id: id })), error: null };
      if (opts.purgeError) return { data: null, error: { message: "boom" } };
      purged.push(args!.p_school);
      return { data: true, error: null };
    }),
    storage: {
      from: (bucket: string) => ({
        list: async (prefix: string, o: { limit: number; offset: number }) => {
          const entries = files[bucket]?.[prefix] ?? [];
          const page = entries.slice(o.offset, o.offset + o.limit);
          return { data: page.map((n) => (n.endsWith("/") ? { name: n.slice(0, -1), id: null } : { name: n, id: "f" })), error: null };
        },
        remove: async (paths: string[]) => {
          if (opts.failRemove && paths.some((p) => p.startsWith(opts.failRemove!))) return { data: null, error: { message: "denied" } };
          removed.push(...paths.map((p) => `${bucket}/${p}`));
          return { data: [], error: null };
        },
      }),
    },
  };
  return { client: client as unknown as SupabaseClient, removed, purged };
}

describe("cronAuthorized", () => {
  const secret = "x".repeat(40);
  it("accepts only the exact bearer secret", () => {
    expect(cronAuthorized(`Bearer ${secret}`, secret)).toBe(true);
    expect(cronAuthorized(`Bearer ${secret}y`, secret)).toBe(false);
    expect(cronAuthorized(secret, secret)).toBe(false);
    expect(cronAuthorized(null, secret)).toBe(false);
  });
  it("refuses everything when the secret is missing or short", () => {
    expect(cronAuthorized("Bearer ", undefined)).toBe(false);
    expect(cronAuthorized("Bearer short", "short")).toBe(false);
  });
});

describe("removeSchoolFiles", () => {
  it("removes nested files of the school in every bucket, nothing else", async () => {
    const many = Array.from({ length: 1205 }, (_, i) => `r${i}.pdf`);
    const { client, removed } = fake({
      "report-cards": { [A]: ["term1/", "logo.pdf"], [`${A}/term1`]: many, [B]: ["keep.pdf"] },
      exports: { [A]: ["e.zip"] },
    });
    expect(await removeSchoolFiles(client, A)).toBe(1207);
    expect(removed).toContain(`report-cards/${A}/term1/r1204.pdf`);
    expect(removed).toContain(`exports/${A}/e.zip`);
    expect(removed.some((p) => p.includes(B))).toBe(false);
  });
  it("refuses a school id that is not a uuid (no path tricks)", async () => {
    const { client } = fake({});
    await expect(removeSchoolFiles(client, "../other")).rejects.toThrow("invalid school id");
  });
});

describe("runSchoolDeletion", () => {
  it("removes files, then purges every due school", async () => {
    const { client, purged } = fake({ exports: { [A]: ["e.zip"] } }, { due: [A, B] });
    const r = await runSchoolDeletion(client);
    expect(r).toEqual({ purged: [A, B], failed: [], filesRemoved: 1, errorLogPurged: 3 });
    expect(purged).toEqual([A, B]);
  });
  it("keeps the school row when its files could not be removed", async () => {
    const { client, purged } = fake({ exports: { [A]: ["e.zip"], [B]: ["b.zip"] } }, { due: [A, B], failRemove: A });
    const r = await runSchoolDeletion(client);
    expect(purged).toEqual([B]);
    expect(r.failed).toEqual([{ schoolId: A, step: "files", message: "remove exports: denied" }]);
  });
  it("reports a database error, never hides it", async () => {
    const { client } = fake({}, { due: [A], purgeError: true });
    const r = await runSchoolDeletion(client);
    expect(r.purged).toEqual([]);
    expect(r.failed).toEqual([{ schoolId: A, step: "database", message: "boom" }]);
  });
});
