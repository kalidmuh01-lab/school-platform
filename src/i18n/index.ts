import en from "./en.json";
import so from "./so.json";

export const locales = ["en", "so"] as const;
export type Locale = (typeof locales)[number];
export type Dictionary = typeof en;

const dictionaries: Record<Locale, Dictionary> = { en, so };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}

/** Every dot-separated key path that ends in a string. Used by the parity test. */
export function keyPaths(value: unknown, prefix = ""): string[] {
  if (typeof value === "string") return [prefix];
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Translation value at "${prefix}" must be a string or an object`);
  }
  return Object.entries(value).flatMap(([key, child]) => keyPaths(child, prefix ? `${prefix}.${key}` : key));
}
