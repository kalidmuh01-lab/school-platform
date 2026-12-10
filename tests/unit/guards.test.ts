import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import path from "node:path";

const run = (script: string, root: string) =>
  spawnSync(process.execPath, [path.join("scripts", script), root], { encoding: "utf8" });
// Names are split so the guards do not flag this test file itself.
const KEY = ["SUPABASE", "SERVICE", "ROLE", "KEY"].join("_");
const fixture = (name: string) => path.join("tests", "fixtures", "guards", name);

describe("guard-service-role", () => {
  it("passes on this repo", () => expect(run("guard-service-role.mjs", ".").status).toBe(0));
  it("passes when the key is only used in src/server/privileged/", () =>
    expect(run("guard-service-role.mjs", fixture("good")).status).toBe(0));
  it("fails on service role key and admin client outside privileged", () => {
    const r = run("guard-service-role.mjs", fixture("bad"));
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("src/app/page.ts:1");
    expect(r.stderr).toContain("Supabase admin auth client");
  });
});

describe("guard-public-env", () => {
  it("passes on this repo", () => expect(run("guard-public-env.mjs", ".").status).toBe(0));
  it("passes on safe public vars and an empty .env.example", () =>
    expect(run("guard-public-env.mjs", fixture("good")).status).toBe(0));
  it("fails on a secret-looking NEXT_PUBLIC_ var and a filled .env.example", () => {
    const r = run("guard-public-env.mjs", fixture("bad"));
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`NEXT_PUBLIC_${KEY.slice("SUPABASE_".length)} looks like a secret`);
    expect(r.stderr).toContain(`${KEY} must have no value`);
  });
});
