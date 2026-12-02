import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// R8: every third-party GitHub Action must be pinned to a full commit SHA,
// so a moved tag cannot change what runs in CI.
const dir = join(process.cwd(), ".github", "workflows");
const files = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f));

function unpinned(text: string): string[] {
  const bad: string[] = [];
  for (const line of text.split("\n")) {
    const m = line.match(/^\s*(?:-\s*)?uses:\s*["']?([^"'\s#]+)/);
    const ref = m?.[1];
    if (!ref) continue;
    if (ref.startsWith("./") || ref.startsWith("docker://")) continue;
    if (!/@[0-9a-f]{40}$/.test(ref)) bad.push(ref);
  }
  return bad;
}

describe("unpinned()", () => {
  it("flags tags and branches", () => {
    expect(unpinned("      - uses: actions/checkout@v4")).toEqual(["actions/checkout@v4"]);
    expect(unpinned("        uses: foo/bar@main")).toEqual(["foo/bar@main"]);
  });
  it("accepts a full SHA and local actions", () => {
    expect(unpinned("      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4")).toEqual([]);
    expect(unpinned("      - uses: ./.github/actions/x")).toEqual([]);
  });
});

describe("workflows", () => {
  it("has workflow files", () => { expect(files.length).toBeGreaterThan(0); });
  for (const f of files) {
    it(`${f} pins every action by SHA`, () => {
      expect(unpinned(readFileSync(join(dir, f), "utf8"))).toEqual([]);
    });
  }
});
