#!/usr/bin/env node
// Fails if a NEXT_PUBLIC_ variable looks like a secret, or if .env.example contains values.
// Usage: node scripts/guard-public-env.mjs [root]
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { codeFiles, lineOf } from "./lib-scan.mjs";

const root = path.resolve(process.argv[2] ?? ".");
const SECRET_WORDS = /(SECRET|SERVICE|PRIVATE|PASSWORD|PASSWD|PWD|TOKEN|CREDENTIAL|ADMIN|JWT|ROLE_KEY|DB_URL|DATABASE)/;
const ALLOWED = new Set(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"]);
const violations = [];

for (const { rel, text } of codeFiles(root, { extraFiles: [/^\.env/] })) {
  if (rel.startsWith("scripts/guard-")) continue;
  for (const m of text.matchAll(/NEXT_PUBLIC_[A-Z0-9_]+/g)) {
    if (!ALLOWED.has(m[0]) && SECRET_WORDS.test(m[0].slice("NEXT_PUBLIC_".length))) {
      violations.push(`${rel}:${lineOf(text, m.index)} ${m[0]} looks like a secret`);
    }
  }
}

const example = path.join(root, ".env.example");
if (existsSync(example)) {
  readFileSync(example, "utf8").split("\n").forEach((line, i) => {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (m && m[2].trim() !== "") violations.push(`.env.example:${i + 1} ${m[1]} must have no value`);
  });
}

if (violations.length) {
  console.error("guard-public-env: FAILED");
  for (const v of violations) console.error(`  ${v}`);
  process.exit(1);
}
console.log("guard-public-env: OK");
