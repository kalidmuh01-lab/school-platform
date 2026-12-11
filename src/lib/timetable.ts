import { UUID } from "@/lib/validate";

/**
 * Timetable helpers (step 3.4). Pure functions: the page and the server actions use them, the
 * database still decides every read and write (RLS, foreign keys, the archived-year trigger).
 */

export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const SCHOOL_DAYS: readonly Weekday[] = [1, 2, 3, 4, 5];
export const ALL_DAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7];

export type LessonInput = {
  classId: string; termId: string; weekday: Weekday; periodId: string; subjectId: string;
  teacherId: string | null; room: string | null;
};
export type PeriodInput = { name: string; starts_at: string; ends_at: string; sort_order: number };
export type LessonError = "slot_taken" | "teacher_busy" | "archived" | "forbidden" | "invalid_input";

/** "08:00:00" from the database as "08:00". */
export function hhmm(time: string): string {
  return time.slice(0, 5);
}

/**
 * The term to show: the requested one if it is a term of the class's year, else the term we are
 * in, else the latest that has started, else the first. Same rule as the grades page.
 */
export function pickTerm<T extends { id: string; starts_on: string; ends_on: string }>(
  terms: readonly T[], today: string, requested?: string,
): T | undefined {
  return terms.find((x) => x.id === requested)
    ?? terms.find((x) => x.starts_on <= today && today <= x.ends_on)
    ?? [...terms].reverse().find((x) => x.starts_on <= today)
    ?? terms[0];
}

/** Monday to Friday, plus Saturday or Sunday only when a lesson is on that day. */
export function visibleDays(entries: readonly { weekday: number }[]): Weekday[] {
  const used = new Set(entries.map((e) => e.weekday));
  return ALL_DAYS.filter((d) => d <= 5 || used.has(d));
}

/** One cell per day and lesson time. */
export function gridKey(weekday: number, periodId: string): string {
  return `${weekday}:${periodId}`;
}

const id = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "");
  return UUID.test(v) ? v : null;
};

/** Reads the "add lesson" form. The school is never read from the form. */
export function parseLesson(f: FormData): LessonInput | null {
  const classId = id(f, "classId");
  const termId = id(f, "termId");
  const periodId = id(f, "periodId");
  const subjectId = id(f, "subjectId");
  const rawWeekday = String(f.get("weekday") ?? "");
  const weekday = /^[1-7]$/.test(rawWeekday) ? (Number(rawWeekday) as Weekday) : null;
  const rawTeacher = String(f.get("teacherId") ?? "");
  const teacherId = rawTeacher === "" ? null : id(f, "teacherId");
  const room = String(f.get("room") ?? "").trim();
  if (!classId || !termId || !periodId || !subjectId || !weekday || (rawTeacher !== "" && !teacherId) || room.length > 50) {
    return null;
  }
  return { classId, termId, weekday, periodId, subjectId, teacherId, room: room || null };
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

/** Reads the "add lesson time" form. Times are HH:MM (seconds from some browsers are dropped). */
export function parsePeriod(f: FormData): PeriodInput | null {
  const name = String(f.get("name") ?? "").trim();
  const start = String(f.get("starts_at") ?? "");
  const end = String(f.get("ends_at") ?? "");
  const rawOrder = String(f.get("sort_order") ?? "").trim();
  const order = /^\d{1,2}$/.test(rawOrder) ? Number(rawOrder) : null;
  if (!name || name.length > 50 || !TIME.test(start) || !TIME.test(end) || order === null || order > 50) return null;
  const starts_at = hhmm(start);
  const ends_at = hhmm(end);
  if (ends_at <= starts_at) return null;
  return { name, starts_at, ends_at, sort_order: order };
}

/** Turns a database refusal into a message key. */
export function lessonError(error: { code?: string; message?: string } | null): LessonError | null {
  if (!error) return null;
  const message = error.message ?? "";
  if (error.code === "23505") return message.includes("timetable_entries_teacher_slot") ? "teacher_busy" : "slot_taken";
  if (error.code === "42501" && message.includes("archived")) return "archived";
  if (error.code === "23503" || error.code === "23514" || error.code === "22P02") return "invalid_input";
  return "forbidden";
}
