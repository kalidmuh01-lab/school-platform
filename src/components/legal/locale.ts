import { locales, type Locale } from "@/i18n";
import { tenantLocale } from "@/lib/tenant";
import { getTenant } from "@/lib/tenant-server";

export type LegalSearchParams = Promise<{ lang?: string | string[] }>;

/**
 * Language of a legal page: ?lang= when it names a known locale, else the language of the
 * school whose address this is (English on the platform domain and on unknown hosts).
 */
export async function legalLocale(searchParams: LegalSearchParams): Promise<{ locale: Locale; explicit: boolean }> {
  const raw = (await searchParams).lang;
  const asked = locales.find((l) => l === raw);
  if (asked) return { locale: asked, explicit: true };
  return { locale: tenantLocale(await getTenant()), explicit: false };
}
