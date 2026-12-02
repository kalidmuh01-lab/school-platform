export type YearEndInput = { name: string; startsOn: string; endsOn: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Validates the new school year. Dates must be real calendar dates, end after start. */
export function parseYearEnd(get: (k: string) => unknown): YearEndInput | null {
  const name = String(get("name") ?? "").trim();
  const startsOn = String(get("startsOn") ?? "");
  const endsOn = String(get("endsOn") ?? "");
  if (name.length < 1 || name.length > 50 || !DATE.test(startsOn) || !DATE.test(endsOn)) return null;
  const s = new Date(`${startsOn}T00:00:00Z`);
  const e = new Date(`${endsOn}T00:00:00Z`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
  if (s.toISOString().slice(0, 10) !== startsOn || e.toISOString().slice(0, 10) !== endsOn) return null;
  return e > s ? { name, startsOn, endsOn } : null;
}
