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

/**
 * For short lists that keep a fixed limit: query limit + 1 rows, then call this.
 * `cut` is true when there were more rows than the limit, so the page can say "list cut".
 */
export function cutList<T>(rows: T[] | null | undefined, limit: number): { rows: T[]; cut: boolean } {
  const all = rows ?? [];
  return { rows: all.slice(0, limit), cut: all.length > limit };
}

/**
 * Reads every row with .range() pages (the query must have a stable order).
 * Stops at `max` rows and reports `cut`, so nothing is dropped silently.
 */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  size = 1000,
  max = 20_000,
): Promise<{ rows: T[]; cut: boolean; error: unknown }> {
  const rows: T[] = [];
  for (let from = 0; from < max; from += size) {
    const to = Math.min(from + size, max) - 1;
    const { data, error } = await page(from, to);
    if (error) return { rows: [], cut: false, error };
    rows.push(...(data ?? []));
    if ((data ?? []).length < to - from + 1) return { rows, cut: false, error: null };
  }
  return { rows, cut: true, error: null };
}
