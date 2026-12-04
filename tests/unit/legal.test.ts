import { describe, expect, it } from "vitest";
import en from "@/i18n/en.json";
import so from "@/i18n/so.json";
import { parseBlocks, parseInline } from "@/components/legal/markup";
import { LEGAL_DOCS, LEGAL_VALUES } from "@/lib/legal";

const values = { company: "Acme Ltd", privacyEmail: "privacy@example.test", address: "[ADDRESS]" };

describe("legal markup", () => {
  it("splits paragraphs on blank lines and keeps line breaks inside a paragraph", () => {
    expect(parseBlocks("One.\nTwo.\n\nThree.")).toEqual([
      { kind: "p", lines: ["One.", "Two."] },
      { kind: "p", lines: ["Three."] },
    ]);
  });

  it("turns a block of '- ' lines into a list", () => {
    expect(parseBlocks("Intro:\n\n- a\n- b")).toEqual([
      { kind: "p", lines: ["Intro:"] },
      { kind: "ul", items: ["a", "b"] },
    ]);
  });

  it("fills tokens, marks bold text, links emails and flags placeholders", () => {
    expect(parseInline("**Hi** {company}, write to {privacyEmail} at {address}.", values)).toEqual([
      { kind: "strong", text: "Hi" },
      { kind: "text", text: " " },
      { kind: "text", text: "Acme Ltd" },
      { kind: "text", text: ", write to " },
      { kind: "email", text: "privacy@example.test" },
      { kind: "text", text: " at " },
      { kind: "placeholder", text: "[ADDRESS]" },
      { kind: "text", text: "." },
    ]);
  });

  it("leaves an unknown token visible instead of hiding it", () => {
    expect(parseInline("{nope}", values)).toEqual([{ kind: "text", text: "{nope}" }]);
  });

  it("does not link an email placeholder that is not an address yet", () => {
    expect(parseInline("{privacyEmail}", { privacyEmail: "[PRIVACY EMAIL]" })).toEqual([
      { kind: "placeholder", text: "[PRIVACY EMAIL]" },
    ]);
  });
});

/** Every string under legal.<doc>, with its key path. */
function texts(dict: typeof en): [string, string][] {
  const out: [string, string][] = [];
  const walk = (v: unknown, p: string) => {
    if (typeof v === "string") out.push([p, v]);
    else for (const [k, c] of Object.entries(v as object)) walk(c, `${p}.${k}`);
  };
  for (const doc of LEGAL_DOCS) walk(dict.legal[doc], doc);
  return out;
}
const tokens = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("legal texts", () => {
  it("use only tokens that exist in the legal constants", () => {
    for (const dict of [en, so]) {
      for (const [path, text] of texts(dict)) {
        for (const tok of tokens(text)) expect(Object.keys(LEGAL_VALUES), `${path}: {${tok}}`).toContain(tok);
      }
    }
  });

  it("English and Somali use the same tokens in every text", () => {
    const soTexts = new Map(texts(so));
    for (const [path, text] of texts(en)) expect(tokens(soTexts.get(path) ?? ""), path).toEqual(tokens(text));
  });

  it("every section has a title and a body", () => {
    for (const doc of LEGAL_DOCS) {
      for (const [key, s] of Object.entries(en.legal[doc].sections)) {
        expect(key).toMatch(/^[a-z]+(-[a-z]+)*$/);
        expect(Object.keys(s).sort()).toEqual(["body", "title"]);
      }
    }
  });
});
