/** Pure helpers for the super admin console. Access is checked in the database, not here. */

export type SchoolStatus = "active" | "suspended" | "leaving" | "deleted";
export type StatusAction = "suspend" | "reactivate" | "request_deletion";
export type Template = "kenya_cbc" | "madrasa" | "blank";
export type CreateSchoolInput = { name: string; slug: string; template: Template; locale: "en" | "so" };

const RESERVED = new Set(["admin", "www", "api", "app", "mail", "static"]);
const SLUG_SHAPE = /^[a-z0-9](-?[a-z0-9])*$/;

/** Same rule as the schools.slug check in the database. */
export const SLUG = {
  test(s: string): boolean {
    return SLUG_SHAPE.test(s) && s.length >= 2 && s.length <= 63 && !RESERVED.has(s);
  },
};

export function slugFromName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

export function schoolHostname(slug: string, rootDomain: string): string {
  return `${slug}.${rootDomain.toLowerCase().replace(/:\d+$/, "")}`;
}

/** The invite link goes to the school's own domain; local dev keeps http and the port. */
export function inviteRedirect(schoolHost: string, requestHost: string): string {
  const port = /:(\d+)$/.exec(requestHost)?.[1];
  const local = /(^|\.)localhost$/.test(schoolHost);
  return `${local ? "http" : "https"}://${schoolHost}${local && port ? `:${port}` : ""}/auth/confirm`;
}

/**
 * Fix 5: the invite link of a school is built from its slug and PLATFORM_ROOT_DOMAIN only. The
 * request's host is read for the dev port alone, so a forged Host header cannot point the link
 * (and its one-time token) at another site.
 */
export function schoolInviteRedirect(slug: string, rootDomain: string, requestHost: string): string {
  return inviteRedirect(schoolHostname(slug, rootDomain), requestHost);
}

export function parseCreateSchool(form: FormData): CreateSchoolInput | null {
  const name = String(form.get("name") ?? "").trim();
  const rawSlug = String(form.get("slug") ?? "").trim();
  const slug = rawSlug === "" ? slugFromName(name) : rawSlug;
  const template = String(form.get("template") ?? "");
  const locale = String(form.get("locale") ?? "");
  if (name.length < 2 || name.length > 200) return null;
  if (!SLUG.test(slug)) return null;
  if (template !== "kenya_cbc" && template !== "madrasa" && template !== "blank") return null;
  if (locale !== "en" && locale !== "so") return null;
  return { name, slug, template, locale };
}

/** Allowed status moves from the console. "deleted" is only ever set by the deletion job. */
export function nextStatus(current: string, action: string): SchoolStatus | null {
  if (action === "suspend" && current === "active") return "suspended";
  if (action === "reactivate" && (current === "suspended" || current === "leaving")) return "active";
  if (action === "request_deletion" && (current === "active" || current === "suspended")) return "leaving";
  return null;
}
