import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/Icon";

/** White rounded card with a title row and an optional link on the right. */
export function Panel({ title, action, children, testId }: {
  title: string; action?: { href: string; label: string }; children: ReactNode; testId?: string;
}) {
  const id = `panel-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <section data-testid={testId} aria-labelledby={id} className="flex flex-col gap-3 rounded-3xl bg-white p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="font-display text-xl font-extrabold text-slate-900">{title}</h2>
        {action && <Link href={action.href} className="-my-2 -mr-2 inline-flex min-h-11 shrink-0 items-center rounded-full whitespace-nowrap px-2 text-sm font-bold text-primary-dark hover:underline">{action.label}</Link>}
      </div>
      <div>{children}</div>
    </section>
  );
}

const TONES = {
  plain: { box: "bg-white", value: "text-slate-900", label: "text-slate-600" },
  good: { box: "bg-green-50", value: "text-green-800", label: "text-green-800" },
  warn: { box: "bg-amber-50", value: "text-amber-900", label: "text-amber-900" },
  bad: { box: "bg-red-50", value: "text-red-800", label: "text-red-800" },
} as const;

/** Number tile. The colour says what the number means: green done, sand needs doing, clay a problem. */
export function Stat({ label, value, tone = "plain", href, hint }: {
  label: string; value: number | string; tone?: keyof typeof TONES; href?: string; hint?: string;
}) {
  const c = TONES[tone];
  const body = (
    <>
      <span className={`text-sm font-semibold ${c.label}`}>{label}</span>
      <span className={`font-display text-3xl font-black tabular-nums ${c.value}`}>{value}</span>
      {hint && <span className={`text-sm ${c.label}`}>{hint}</span>}
    </>
  );
  const cls = `flex flex-col gap-1 rounded-3xl px-5 py-4 ${c.box}`;
  return href ? <Link href={href} className={`${cls} hover:ring-2 hover:ring-slate-200`}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** One row in a list card: icon chip, label, short hint, chevron. */
export function LinkRow({ href, label, hint, icon }: { href: string; label: string; hint?: string; icon?: IconName }) {
  return (
    <Link href={href} className="group -mx-2 flex items-center gap-3 rounded-2xl px-2 py-2.5 hover:bg-slate-50">
      {icon && (
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary-tint text-primary-dark">
          <Icon name={icon} className="size-5" />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-bold text-slate-900">{label}</span>
        {hint && <span className="line-clamp-2 text-sm text-slate-600">{hint}</span>}
      </span>
      <span aria-hidden className="text-lg text-slate-400 group-hover:text-slate-700">›</span>
    </Link>
  );
}
