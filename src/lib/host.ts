/** Lower-case host name without port. Returns "" for a missing or malformed host. */
export function normalizeHost(raw: string | null | undefined): string {
  if (!raw) return "";
  const host = raw.trim().toLowerCase();
  if (host.startsWith("[")) return ""; // IPv6 literals are never a school
  const name = host.split(":")[0] ?? "";
  return /^[a-z0-9.-]{1,253}$/.test(name) ? name : "";
}

export type HostKind = "root" | "admin" | "school";

/** Routing only. Which school a host belongs to is looked up in the database, never trusted. */
export function classifyHost(host: string, root: string): HostKind {
  if (host === root || host === `www.${root}`) return "root";
  if (host === `admin.${root}`) return "admin";
  return "school";
}

/**
 * The host this request was sent to. Next sets `x-forwarded-host` from `host` on every incoming
 * request (if absent) and keeps it when it re-renders a page after a server-action redirect, where
 * `host` becomes the internal origin. So it is read first, like Next itself does for the origin.
 * Host is only routing and branding: access is always checked against memberships with RLS.
 */
export function requestHost(h: { get(name: string): string | null }): string {
  const forwarded = h.get("x-forwarded-host")?.split(",")[0];
  return normalizeHost(forwarded || h.get("host"));
}
