/** Month names come from the translation files (dates.m01 … dates.m12). */
export type DateWords = Record<"m01" | "m02" | "m03" | "m04" | "m05" | "m06" | "m07" | "m08" | "m09" | "m10" | "m11" | "m12", string>;

/**
 * "2026-12-09" -> "09 Dec 2026": always day, month, year, whatever language the browser uses.
 * Returns null for anything that is not a real ISO date, so the field shows its placeholder.
 */
export function formatIsoDate(iso: string | null | undefined, words: DateWords): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  if (!m) return null;
  const [, y, mo, d] = m;
  const month = words[`m${mo}` as keyof DateWords];
  const day = Number(d);
  if (!month || day < 1 || day > new Date(Date.UTC(Number(y), Number(mo), 0)).getUTCDate()) return null;
  return `${d} ${month} ${y}`;
}
