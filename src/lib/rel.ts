/** A to-one join from supabase-js without generated types is typed as an array; this reads it as one row. */
export function one<T>(v: T | T[] | null | undefined): T | null {
  return Array.isArray(v) ? (v[0] ?? null) : (v ?? null);
}
