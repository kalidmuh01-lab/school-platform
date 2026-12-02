import type { Locale } from "@/i18n";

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

export function tenantLocale(t: Tenant): Locale {
  return t.kind === "school" ? t.locale : "en";
}
