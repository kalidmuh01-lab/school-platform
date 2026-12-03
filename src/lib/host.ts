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
export function classifyHost(host: string, root: string, adminHost = ""): HostKind {
  if (host === root || host === `www.${root}`) return "root";
  if (host === `admin.${root}` || (adminHost !== "" && host === adminHost)) return "admin";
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

/**
 * R7: a client may send its own `x-forwarded-host` (Cloudflare tunnels pass it through), which
 * `requestHost` reads first. The proxy calls this on every incoming request so the header always
 * equals the real `host`. Internal re-renders after a server action keep the pinned value.
 */
export function pinForwardedHost(headers: Headers): void {
  const host = headers.get("host");
  // After a server action redirect, Next fetches the page again from its own internal origin
  // (host = localhost) and carries the real host only in x-forwarded-host: keep it there.
  // A tunnel or Vercel always sends the public host, so a client cannot reach this branch.
  if (isInternalOrigin(host)) return;
  if (host) headers.set("x-forwarded-host", host);
  else headers.delete("x-forwarded-host");
}

const INTERNAL = new Set(["localhost", "127.0.0.1", "0.0.0.0"]);
function isInternalOrigin(host: string | null): boolean {
  return INTERNAL.has(normalizeHost(host));
}
