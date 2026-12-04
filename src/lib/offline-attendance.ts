/**
 * Offline attendance: when a save fails because there is no signal, the marks are kept in the
 * phone's localStorage and sent when the signal comes back. Only ids and statuses are stored,
 * never names. Pure helpers here; the browser part is in classes/[id]/attendance/attendance-form.tsx.
 */
export const ATTENDANCE_STATUSES = ["present", "absent", "late", "excused"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const PENDING_PREFIX = "darilmi-attendance:";
/** Marks older than this are dropped instead of sent (a wrong day is worse than a missing one). */
export const PENDING_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type PendingAttendance = {
  v: 1;
  userId: string;
  classId: string;
  date: string; // YYYY-MM-DD
  statuses: Record<string, AttendanceStatus>; // student id -> status
  savedAt: number; // ms since epoch
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function pendingKey(userId: string, classId: string, date: string): string {
  return `${PENDING_PREFIX}${userId}:${classId}:${date}`;
}

/** Reads the attendance form (s_<studentId> = status) into a pending record. */
export function pendingFromForm(form: FormData, userId: string, now: number): PendingAttendance | null {
  const classId = String(form.get("classId") ?? "");
  const date = String(form.get("date") ?? "");
  if (!UUID.test(classId) || !DAY.test(date) || !UUID.test(userId)) return null;
  const statuses: Record<string, AttendanceStatus> = {};
  for (const [k, v] of form.entries()) {
    if (!k.startsWith("s_")) continue;
    const sid = k.slice(2);
    if (UUID.test(sid) && (ATTENDANCE_STATUSES as readonly string[]).includes(String(v))) statuses[sid] = v as AttendanceStatus;
  }
  return { v: 1, userId, classId, date, statuses, savedAt: now };
}

/** Parses a stored value; anything malformed, from another user or too old gives null. */
export function parsePending(raw: string | null, userId: string, now: number): PendingAttendance | null {
  if (!raw) return null;
  let p: unknown;
  try { p = JSON.parse(raw); } catch { return null; }
  if (!p || typeof p !== "object") return null;
  const r = p as Partial<PendingAttendance>;
  if (r.v !== 1 || r.userId !== userId || !UUID.test(String(r.classId)) || !DAY.test(String(r.date))) return null;
  if (typeof r.savedAt !== "number" || now - r.savedAt > PENDING_MAX_AGE_MS || r.savedAt > now + 60_000) return null;
  if (!r.statuses || typeof r.statuses !== "object") return null;
  const statuses: Record<string, AttendanceStatus> = {};
  for (const [sid, st] of Object.entries(r.statuses)) {
    if (UUID.test(sid) && (ATTENDANCE_STATUSES as readonly string[]).includes(String(st))) statuses[sid] = st as AttendanceStatus;
  }
  return { v: 1, userId, classId: r.classId!, date: r.date!, statuses, savedAt: r.savedAt };
}

/** The form data the server action expects. */
export function pendingToForm(p: PendingAttendance): FormData {
  const f = new FormData();
  f.set("classId", p.classId);
  f.set("date", p.date);
  for (const [sid, st] of Object.entries(p.statuses)) f.set(`s_${sid}`, st);
  return f;
}
