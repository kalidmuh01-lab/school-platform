import Link from "next/link";
import type { Dictionary } from "@/i18n";

/** Query-string notices of the affiliate pages (only these values are ever shown). */
export const AFF_FAILS = ["invalid_input", "forbidden", "unknown_code", "already_reversed", "not_owed", "confirm", "failed"] as const;
export const AFF_DONES = [
  "created", "saved", "referral_set", "referral_ended", "referral_removed", "payment_recorded", "payment_reversed", "marked_paid",
] as const;
export type AffFail = (typeof AFF_FAILS)[number];

const TONE: Record<string, string> = {
  active: "bg-green-50 text-green-800",
  owed: "bg-amber-50 text-amber-900",
  paused: "bg-amber-50 text-amber-900",
  paid: "bg-green-50 text-green-800",
  ended: "bg-slate-100 text-slate-700",
  void: "bg-slate-100 text-slate-700",
};

export function Badge({ value, t }: { value: string; t: Dictionary }) {
  const a = t.affiliates;
  const label = (a.status as Record<string, string>)[value] ?? (a.lineStatus as Record<string, string>)[value] ?? value;
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-medium ${TONE[value] ?? TONE.void}`}>{label}</span>;
}

/** Previous / page n of m / next, for server-paged lists. */
export function Pager({ page, pages, href, label, t }: {
  page: number; pages: number; href: (n: number) => string; label: string; t: Dictionary;
}) {
  if (pages <= 1) return null;
  return (
    <nav className="flex items-center justify-between text-sm" aria-label={label}>
      {page > 0 ? <Link href={href(page - 1)} className="underline">{t.affiliates.list.previous}</Link> : <span />}
      <span>{page + 1} / {pages}</span>
      {page + 1 < pages ? <Link href={href(page + 1)} className="underline">{t.affiliates.list.next}</Link> : <span />}
    </nav>
  );
}

export const field = "rounded border border-slate-400 p-2 text-base";
export const box = "flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:p-5";
export const primary = "rounded bg-primary px-4 py-2.5 font-medium text-white hover:bg-primary-dark";
export const secondary = "rounded border border-slate-400 bg-white px-4 py-2.5";
