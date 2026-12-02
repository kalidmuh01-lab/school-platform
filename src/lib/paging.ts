/** Server paging helpers (CLAUDE.md 9.5): every list is paged with .range(), never cut silently. */

/** Page number from a query string value: 0-based, never negative, never NaN, capped. */
export function pageParam(raw: string | undefined, max = 10_000): number {
  const n = Number.parseInt(raw ?? "0", 10);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, max);
}

/** Inclusive [from, to] for PostgREST .range(). */
export function pageRange(page: number, size: number): [number, number] {
  return [page * size, page * size + size - 1];
}

/** Number of pages for a total row count (at least 1). */
export function pageCount(total: number | null | undefined, size: number): number {
  return Math.max(1, Math.ceil((total ?? 0) / size));
}
