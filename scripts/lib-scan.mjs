import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "coverage", "playwright-report", "test-results", "out"]);
const CODE_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);

/** Yields { rel, text } for every code file under root. Skips build output and test fixtures. */
export function* codeFiles(root, { extraFiles = [] } = {}) {
  const stack = [""];
  while (stack.length) {
    const dir = stack.pop();
    for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = path.posix.join(dir.split(path.sep).join("/"), entry.name);
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name) || rel === "tests/fixtures") continue;
        stack.push(rel);
      } else if (CODE_EXT.has(path.extname(entry.name)) || extraFiles.some((re) => re.test(entry.name))) {
        yield { rel, text: readFileSync(path.join(root, rel), "utf8") };
      }
    }
  }
}

export function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}
