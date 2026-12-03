import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cronAuthorized, expireOldExports, removeSchoolFiles, runSchoolDeletion } from "@/server/privileged/school-deletion";

const A = "5c000000-0000-0000-0000-000000000005";
const B = "5c000000-0000-0000-0000-000000000004";

type Files = Record<string, Record<string, string[]>>; // bucket -> folder -> entries ("x/" = folder)
function fake(files: Files, opts: { due?: string[]; failRemove?: string; purgeError?: boolean; exportsDue?: { id: string; school_id: string; file_path: string }[]; expireError?: string } = {}) {
  const removed: string[] = [];
  const purged: string[] = [];
  const expired: string[] = [];
  const client = {
    rpc: vi.fn(async (fn: string, args?: { p_school?: string; p_id?: string }) => {
      if (fn === "exports_due_expiry") return { data: opts.exportsDue ?? [], error: null };
      if (fn === "expire_export") {
        if (opts.expireError === args!.p_id) return { data: null, error: { message: "db down" } };
        expired.push(args!.p_id!);
        return { data: true, error: null };
      }
      if (fn === "purge_old_errors") return { data: 3, error: null };
      if (fn === "school_deletion_due") return { data: (opts.due ?? []).map((id) => ({ school_id: id })), error: null };
      if (opts.purgeError) return { data: null, error: { message: "boom" } };
      purged.push(args!.p_school!);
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
  return { client: client as unknown as SupabaseClient, removed, purged, expired };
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
    expect(r).toEqual({ purged: [A, B], failed: [], filesRemoved: 1, errorLogPurged: 3, exportsExpired: 0, exportsFailed: 0 });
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

describe("expireOldExports (R14)", () => {
  const E1 = "e1400000-0000-0000-0000-000000000001";
  const E2 = "e1400000-0000-0000-0000-000000000002";
  it("removes the zip first, then marks the row expired", async () => {
    const { client, removed, expired } = fake({}, { exportsDue: [{ id: E1, school_id: A, file_path: `${A}/${E1}.zip` }] });
    expect(await expireOldExports(client)).toEqual({ expired: 1, failed: [] });
    expect(removed).toEqual([`exports/${A}/${E1}.zip`]);
    expect(expired).toEqual([E1]);
  });
  it("keeps the row when the file could not be removed (retried next run)", async () => {
    const { client, expired } = fake({}, {
      failRemove: A,
      exportsDue: [{ id: E1, school_id: A, file_path: `${A}/${E1}.zip` }, { id: E2, school_id: B, file_path: `${B}/${E2}.zip` }],
    });
    const r = await expireOldExports(client);
    expect(r.expired).toBe(1);
    expect(r.failed).toEqual([{ exportId: E1, message: "remove: denied" }]);
    expect(expired).toEqual([E2]);
  });
  it("never removes a path outside the export's own file", async () => {
    const { client, removed } = fake({}, { exportsDue: [{ id: E1, school_id: A, file_path: `${B}/${E1}.zip` }] });
    const r = await expireOldExports(client);
    expect(r.failed[0]?.message).toBe("unexpected file path");
    expect(removed).toEqual([]);
  });
  it("reports a database error, never hides it", async () => {
    const { client } = fake({}, { expireError: E1, exportsDue: [{ id: E1, school_id: A, file_path: `${A}/${E1}.zip` }] });
    expect((await expireOldExports(client)).failed).toEqual([{ exportId: E1, message: "db down" }]);
  });
  it("runs inside the daily deletion job", async () => {
    const { client, expired } = fake({}, { exportsDue: [{ id: E1, school_id: A, file_path: `${A}/${E1}.zip` }] });
    const r = await runSchoolDeletion(client);
    expect(r.exportsExpired).toBe(1);
    expect(r.exportsFailed).toBe(0);
    expect(expired).toEqual([E1]);
  });
});
