import { notFound } from "next/navigation";
import type { Dictionary } from "@/i18n";
import { getDictionary } from "@/i18n";
import { requireAccess } from "@/lib/session";

/** Page guard for the console: admin host and super admin (requireAccess), else not found. */
export async function requirePlatformPage() {
  const ctx = await requireAccess();
  if (ctx.tenant.kind !== "admin") notFound();
  return { ...ctx, t: getDictionary("en") };
}

const TONE: Record<string, string> = {
  active: "bg-green-50 text-green-800",
  suspended: "bg-amber-50 text-amber-900",
  leaving: "bg-red-50 text-red-800",
  deleted: "bg-slate-100 text-slate-700",
};

export function StatusBadge({ status, t }: { status: string; t: Dictionary }) {
  const label = (t.platform.status as Record<string, string>)[status] ?? status;
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-medium ${TONE[status] ?? TONE.deleted}`}>{label}</span>;
}

export function Notice({ kind, text }: { kind: "error" | "done"; text: string }) {
  return kind === "error"
    ? <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{text}</p>
    : <p role="status" className="rounded-lg border border-green-300 bg-green-50 p-3 text-sm text-green-900">{text}</p>;
}

export function pick<T extends string>(value: string | undefined, allowed: readonly T[]): T | undefined {
  return allowed.find((a) => a === value);
}

export const FAILS = ["invalid_input", "slug_taken", "forbidden", "admin_limit", "already_member", "bad_status", "confirm", "failed"] as const;
export const DONES = ["created", "invited", "suspended", "reactivated", "deletion_requested"] as const;
