/**
 * "Find your school" on the platform domain: turn a typed school address into that school's
 * sign-in URL. Pure string work with no database lookup, so the page never reveals which schools
 * exist. The target host is always `{slug}.{PLATFORM_ROOT_DOMAIN}`: the root domain comes from
 * server config, never from the request, so this cannot become an open redirect.
 */

/** One DNS label: lower-case letters, digits and inner dashes, at most 63 characters. */
const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
/** Hosts that are not schools (admin is the platform console). */
const RESERVED = new Set(["admin", "www"]);

export const LAST_SCHOOL_COOKIE = "last_school";
export const LAST_SCHOOL_MAX_AGE = 60 * 60 * 24 * 365;

/** Lower-cases and trims the input; returns the slug, or null when it is not a valid address. */
export function parseSchoolSlug(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const slug = raw.trim().toLowerCase();
  if (!LABEL.test(slug) || RESERVED.has(slug)) return null;
  return slug;
}

export type Origin = { proto: "http:" | "https:"; port: string };

/**
 * Protocol and port of this request, so the redirect also works locally (http, :3000). Only these
 * two parts are taken from the request; the port is digits only and default ports are dropped.
 */
export function requestOrigin(h: { get(name: string): string | null }): Origin {
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim() === "http" ? "http:" : "https:";
  const host = (h.get("x-forwarded-host")?.split(",")[0] || h.get("host") || "").trim();
  const m = /:(\d{1,5})$/.exec(host);
  const n = m ? Number(m[1]) : 0;
  const isDefault = (proto === "http:" && n === 80) || (proto === "https:" && n === 443);
  return { proto, port: n > 0 && n < 65536 && !isDefault ? `:${n}` : "" };
}

/** The school's address as shown to people: `alpha.example.com`. */
export function schoolAddress(slug: string, rootDomain: string): string {
  return `${slug}.${rootDomain}`;
}

/** `${proto}//${slug}.${rootDomain}${port}/login`. `slug` must come from parseSchoolSlug. */
export function schoolLoginUrl(slug: string, rootDomain: string, origin: Origin): string {
  return `${origin.proto}//${schoolAddress(slug, rootDomain)}${origin.port}/login`;
}
