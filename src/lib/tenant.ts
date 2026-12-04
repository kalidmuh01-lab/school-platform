import type { Locale } from "@/i18n";

export type Tenant =
  | { kind: "root"; locale?: Locale }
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
  return t.kind === "school" ? t.locale : t.kind === "root" ? (t.locale ?? "en") : "en";
}

/** Cookie with the language a person picked with the EN/SO switch (overrides the school default). */
export const LANG_COOKIE = "darilmi_lang";

/** The school's default language (English on the platform website), replaced by the person's own choice when it names a known locale. */
export function withLocaleChoice(t: Tenant, choice: string | undefined): Tenant {
  if (t.kind !== "school" && t.kind !== "root") return t;
  return choice === "en" || choice === "so" ? { ...t, locale: choice } : t;
}
