/**
 * The legal texts are plain strings in the translation files (which allow only strings and
 * objects). A tiny markup keeps them readable there:
 * - a blank line starts a new paragraph, a single line break stays a line break
 * - a block where every line starts with "- " is a bullet list
 * - **text** is bold, {token} is replaced from LEGAL_VALUES
 */
export type Block = { kind: "p"; lines: string[] } | { kind: "ul"; items: string[] };
export type Span = { kind: "text" | "strong" | "email" | "placeholder"; text: string };

export function parseBlocks(body: string): Block[] {
  return body
    .split(/\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk): Block => {
      const lines = chunk.split("\n").map((l) => l.trim());
      return lines.every((l) => l.startsWith("- "))
        ? { kind: "ul", items: lines.map((l) => l.slice(2)) }
        : { kind: "p", lines };
    });
}

const EMAIL = /^[^\s@[\]]+@[^\s@[\]]+\.[a-z]{2,}$/i;

export function parseInline(text: string, values: Record<string, string>): Span[] {
  const out: Span[] = [];
  text.split(/(\*\*[^*]+\*\*)/).forEach((part) => {
    if (!part) return;
    if (part.startsWith("**") && part.endsWith("**")) {
      out.push({ kind: "strong", text: part.slice(2, -2) });
      return;
    }
    part.split(/(\{\w+\})/).forEach((piece) => {
      if (!piece) return;
      const key = /^\{(\w+)\}$/.exec(piece)?.[1];
      const value = key !== undefined ? values[key] : undefined;
      if (value === undefined) out.push({ kind: "text", text: piece });
      else if (value.startsWith("[")) out.push({ kind: "placeholder", text: value });
      else if (EMAIL.test(value)) out.push({ kind: "email", text: value });
      else out.push({ kind: "text", text: value });
    });
  });
  return out;
}
