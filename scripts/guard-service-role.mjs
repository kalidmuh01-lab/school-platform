#!/usr/bin/env node
// Fails if the service role key or a Supabase admin client is used outside src/server/privileged/.
// Usage: node scripts/guard-service-role.mjs [root]
import path from "node:path";
import { codeFiles, lineOf } from "./lib-scan.mjs";

const root = path.resolve(process.argv[2] ?? ".");
const ALLOWED_PREFIX = "src/server/privileged/";
const SELF = new Set(["scripts/guard-service-role.mjs", "scripts/guard-public-env.mjs", "scripts/lib-scan.mjs"]);
const PATTERNS = [
  { re: /SUPABASE_SERVICE_ROLE_KEY/g, why: "service role key" },
  { re: /\bservice_role\b/g, why: "service_role reference" },
  { re: /\.auth\.admin\b/g, why: "Supabase admin auth client" },
];

const violations = [];
for (const { rel, text } of codeFiles(root)) {
  if (rel.startsWith(ALLOWED_PREFIX) || SELF.has(rel)) continue;
  for (const { re, why } of PATTERNS) {
    for (const m of text.matchAll(re)) violations.push(`${rel}:${lineOf(text, m.index)} ${why}`);
  }
}

if (violations.length) {
  console.error(`guard-service-role: FAILED. Only ${ALLOWED_PREFIX} may use these:`);
  for (const v of violations) console.error(`  ${v}`);
  process.exit(1);
}
console.log("guard-service-role: OK");
