import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/Icon";

/** White panel with a compact title row and an optional link on the right. */
export function Panel({ title, action, children, testId }: {
  title: string; action?: { href: string; label: string }; children: ReactNode; testId?: string;
}) {
  const id = `panel-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <section data-testid={testId} aria-labelledby={id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
        <h2 id={id} className="text-base font-semibold text-slate-900">{title}</h2>
        {action && <Link href={action.href} className="text-sm font-medium text-[color:var(--color-accent)] hover:underline">{action.label}</Link>}
      </div>
      <div className="px-4 py-3 sm:px-5">{children}</div>
    </section>
  );
}

/** Small number widget for the right-hand column. */
export function Stat({ label, value, tone = "plain", href }: { label: string; value: number | string; tone?: "plain" | "warn" | "bad"; href?: string }) {
  const color = tone === "bad" ? "text-red-800" : tone === "warn" ? "text-amber-900" : "text-slate-900";
  const body = (
    <>
      <span className={`text-2xl font-semibold tabular-nums ${color}`}>{value}</span>
      <span className="text-sm text-slate-600">{label}</span>
    </>
  );
  const cls = "flex flex-col gap-0.5 rounded-lg border border-slate-200 bg-white px-4 py-3";
  return href ? <Link href={href} className={`${cls} hover:border-slate-300`}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** One row in a list panel: small icon, label, short hint, chevron. */
export function LinkRow({ href, label, hint, icon }: { href: string; label: string; hint?: string; icon?: IconName }) {
  return (
    <Link href={href} className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-slate-50">
      {icon && (
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-700 group-hover:bg-slate-900 group-hover:text-white">
          <Icon name={icon} className="size-5" />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium text-slate-900">{label}</span>
        {hint && <span className="truncate text-sm text-slate-600">{hint}</span>}
      </span>
      <span aria-hidden className="text-slate-400 group-hover:text-slate-700">›</span>
    </Link>
  );
}
