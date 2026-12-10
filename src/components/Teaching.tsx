import Link from "next/link";
import type { ReactNode } from "react";

/** Shared look for the teaching pages (classes, grades, report cards): brand "Hav & sand". */

/** Login-style input: soft grey field that turns white with a petrol border on focus. */
export const FIELD = "rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 text-base font-normal focus:border-primary focus:bg-white";
/** Big petrol action pill (globals.css rounds every .bg-primary). */
export const PILL_PRIMARY = "bg-primary inline-flex min-h-12 items-center justify-center gap-2 font-bold text-white";
/** Quiet outline pill for secondary actions. */
export const PILL_OUTLINE = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-slate-200 bg-white px-5 font-bold text-slate-900 hover:border-slate-300";

/** Smaller pills for dense forms (settings, export, year end); still 44 px high to tap. */
export const PILL_PRIMARY_SM = "bg-primary inline-flex min-h-11 items-center justify-center gap-2 text-sm font-bold text-white";
export const PILL_OUTLINE_SM = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border-2 border-slate-200 bg-white px-5 text-sm font-bold text-slate-900 hover:border-slate-300";
/** For actions that cannot be undone. */
export const PILL_DANGER_SM = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-red-800 px-5 text-sm font-bold text-white hover:bg-red-900";

const PILL_TONES = {
  good: "bg-green-50 text-green-800",
  warn: "bg-amber-50 text-amber-900",
  bad: "bg-red-50 text-red-800",
  info: "bg-primary-tint text-primary-dark",
  plain: "bg-slate-100 text-slate-700",
} as const;
export type PillTone = keyof typeof PILL_TONES;

/** Small status pill. The colour says what it means: green done, sand to do, clay a problem. */
export function Pill({ tone = "plain", children, testId }: { tone?: PillTone; children: ReactNode; testId?: string }) {
  return <span data-testid={testId} className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-sm font-bold ${PILL_TONES[tone]}`}>{children}</span>;
}

/** Round initials chip in front of a person's name (decorative: the name is next to it). */
export function Initials({ first, last }: { first: string; last: string }) {
  return (
    <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-tint font-display text-sm font-black text-primary-dark">
      {(first.trim()[0] ?? "").toUpperCase()}{(last.trim()[0] ?? "").toUpperCase()}
    </span>
  );
}

/**
 * CBC level colours: EE green, ME petrol, AE sand, BE clay. Schools may rename the levels,
 * so an unknown code falls back to its place on the scale (best first).
 */
const LEVELS = [
  { pill: "bg-green-50 text-green-800", checked: "peer-checked:border-green-800 peer-checked:bg-green-50 peer-checked:text-green-800" },
  { pill: "bg-primary-tint text-primary-dark", checked: "peer-checked:border-primary peer-checked:bg-primary-tint peer-checked:text-primary-dark" },
  { pill: "bg-amber-50 text-amber-900", checked: "peer-checked:border-amber-900 peer-checked:bg-amber-50 peer-checked:text-amber-900" },
  { pill: "bg-red-50 text-red-800", checked: "peer-checked:border-red-700 peer-checked:bg-red-50 peer-checked:text-red-700" },
] as const;
const CODE_INDEX: Record<string, number> = { EE: 0, ME: 1, AE: 2, BE: 3 };

export function levelStyle(code: string, index = 0) {
  return LEVELS[CODE_INDEX[code] ?? Math.min(Math.max(index, 0), LEVELS.length - 1)]!;
}

/** A level shown as a coloured pill (code in bold, label beside it when given). */
export function LevelPill({ code, label, index }: { code: string; label?: string; index?: number }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-sm ${levelStyle(code, index).pill}`}>
      <span className="font-black">{code}</span>
      {label && <span className="font-semibold">{label}</span>}
    </span>
  );
}

/** Notices at the top of a page. Only pass role="status" where a test or reader expects it. */
export function Notice({ tone, role, children }: { tone: "good" | "warn" | "bad"; role?: "status" | "alert"; children: ReactNode }) {
  const c = tone === "good" ? "bg-green-50 font-semibold text-green-800" : tone === "warn" ? "bg-amber-50 text-amber-900" : "bg-red-50 text-red-800";
  return <p role={role} className={`rounded-2xl p-3 ${c}`}>{children}</p>;
}

/** Previous / next links for server-paged lists. */
export function Pager({ page, pages, href, labels }: {
  page: number; pages: number; href: (p: number) => string; labels: { previous: string; next: string; pages: string };
}) {
  if (pages <= 1) return null;
  return (
    <nav className="flex items-center justify-between gap-3 text-sm" aria-label={labels.pages}>
      {page > 0 ? <Link href={href(page - 1)} className={`${PILL_OUTLINE} min-h-11 text-sm`}>‹ {labels.previous}</Link> : <span />}
      <span className="font-semibold text-slate-600 tabular-nums">{page + 1} / {pages}</span>
      {page + 1 < pages ? <Link href={href(page + 1)} className={`${PILL_OUTLINE} min-h-11 text-sm`}>{labels.next} ›</Link> : <span />}
    </nav>
  );
}
