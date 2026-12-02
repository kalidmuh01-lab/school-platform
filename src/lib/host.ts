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
