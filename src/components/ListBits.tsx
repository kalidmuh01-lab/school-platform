import Link from "next/link";
import type { ReactNode } from "react";

/** Up to two initials from a person's names. Decorative: the full name is always next to it. */
export function Avatar({ names, className = "size-10 text-sm" }: { names: (string | null | undefined)[]; className?: string }) {
  const initials = names.map((n) => Array.from((n ?? "").trim())[0] ?? "").join("").slice(0, 2).toUpperCase();
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-primary-tint font-display font-black text-primary-dark ${className}`}>
      {initials || "·"}
    </span>
  );
}

const PILL = {
  good: "bg-green-50 text-green-800",
  todo: "bg-amber-50 text-amber-900",
  bad: "bg-red-50 text-red-800",
  info: "bg-primary-tint text-primary-dark",
  muted: "bg-slate-100 text-slate-700",
} as const;
export type PillTone = keyof typeof PILL;

/** Small rounded status label. The colour follows the brand meaning: green done, sand to do, clay a problem. */
export function Pill({ tone, children }: { tone: PillTone; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-bold whitespace-nowrap ${PILL[tone]}`}>{children}</span>;
}

/** Previous / page x of y / next for server-paged lists. Renders nothing for a single page. */
export function Pager({ page, pages, href, label, previous, next }: {
  page: number; pages: number; href: (p: number) => string; label: string; previous: string; next: string;
}) {
  if (pages <= 1) return null;
  const btn = "inline-flex min-h-11 items-center rounded-full border-2 border-slate-200 bg-white px-5 text-sm font-bold text-slate-900 hover:border-slate-300";
  return (
    <nav className="flex items-center justify-between gap-3 text-sm" aria-label={label}>
      {page > 0 ? <Link href={href(page - 1)} className={btn}><span aria-hidden>‹&nbsp;</span>{previous}</Link> : <span />}
      <span className="font-semibold text-slate-600 tabular-nums">{page + 1} / {pages}</span>
      {page + 1 < pages ? <Link href={href(page + 1)} className={btn}>{next}<span aria-hidden>&nbsp;›</span></Link> : <span />}
    </nav>
  );
}
