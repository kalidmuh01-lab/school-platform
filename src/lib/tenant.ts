import type { Locale } from "@/i18n";

/** Set by src/proxy.ts on every request. Routing and branding only, never authorization. */
export const TENANT_HEADER = "x-tenant";

export type Tenant =
  | { kind: "root" }
  | { kind: "admin" }
  | { kind: "unknown" }
  | {
      kind: "school";
      schoolId: string;
      slug: string;
      name: string;
      logoPath: string | null;
      locale: Locale;
      status: string;
    };

export function encodeTenant(t: Tenant): string {
  return encodeURIComponent(JSON.stringify(t));
}

export function decodeTenant(raw: string | null): Tenant {
  if (!raw) return { kind: "unknown" };
  try {
    const t = JSON.parse(decodeURIComponent(raw)) as Tenant;
    return t && typeof t === "object" && "kind" in t ? t : { kind: "unknown" };
  } catch {
    return { kind: "unknown" };
  }
}

export function tenantLocale(t: Tenant): Locale {
  return t.kind === "school" ? t.locale : "en";
}
