import { describe, expect, it } from "vitest";
import { gridKey, hhmm, lessonError, parseLesson, parsePeriod, pickTerm, visibleDays } from "@/lib/timetable";

const ID = {
  cls: "11111111-1111-4111-8111-111111111111",
  term: "22222222-2222-4222-8222-222222222222",
  period: "33333333-3333-4333-8333-333333333333",
  subject: "44444444-4444-4444-8444-444444444444",
  teacher: "55555555-5555-4555-8555-555555555555",
};
const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const lesson = (o: Record<string, string> = {}) => form({
  classId: ID.cls, termId: ID.term, weekday: "2", periodId: ID.period, subjectId: ID.subject, teacherId: ID.teacher, room: " R9 ", ...o,
});

describe("hhmm", () => {
  it("shows hours and minutes only", () => {
    expect(hhmm("08:00:00")).toBe("08:00");
    expect(hhmm("13:40")).toBe("13:40");
  });
});

describe("pickTerm", () => {
  const terms = [
    { id: "t1", starts_on: "2026-01-06", ends_on: "2026-04-04" },
    { id: "t2", starts_on: "2026-04-28", ends_on: "2026-08-01" },
    { id: "t3", starts_on: "2026-08-25", ends_on: "2026-11-20" },
  ];
  it("uses the requested term when it belongs to the class's year", () => {
    expect(pickTerm(terms, "2026-05-01", "t1")?.id).toBe("t1");
  });
  it("ignores a requested term from somewhere else (another class or school)", () => {
    expect(pickTerm(terms, "2026-05-01", "other")?.id).toBe("t2");
  });
  it("defaults to the term we are in", () => {
    expect(pickTerm(terms, "2026-05-01")?.id).toBe("t2");
  });
  it("between terms or after the last one: the latest term that has started", () => {
    expect(pickTerm(terms, "2026-04-20")?.id).toBe("t1");
    expect(pickTerm(terms, "2026-12-11")?.id).toBe("t3");
  });
  it("before the year starts: the first term; no terms: nothing", () => {
    expect(pickTerm(terms, "2025-12-01")?.id).toBe("t1");
    expect(pickTerm([], "2026-05-01")).toBeUndefined();
  });
});

describe("visibleDays", () => {
  it("Monday to Friday by default", () => {
    expect(visibleDays([])).toEqual([1, 2, 3, 4, 5]);
  });
  it("adds Saturday or Sunday only when a lesson is on that day", () => {
    expect(visibleDays([{ weekday: 6 }])).toEqual([1, 2, 3, 4, 5, 6]);
    expect(visibleDays([{ weekday: 7 }, { weekday: 1 }])).toEqual([1, 2, 3, 4, 5, 7]);
  });
});

describe("gridKey", () => {
  it("is one cell per day and lesson time", () => {
    expect(gridKey(2, "p")).toBe("2:p");
  });
});

describe("parseLesson", () => {
  it("reads a full lesson and trims the room", () => {
    expect(parseLesson(lesson())).toEqual({
      classId: ID.cls, termId: ID.term, weekday: 2, periodId: ID.period, subjectId: ID.subject, teacherId: ID.teacher, room: "R9",
    });
  });
  it("teacher and room are optional", () => {
    expect(parseLesson(lesson({ teacherId: "", room: "  " }))).toMatchObject({ teacherId: null, room: null });
  });
  it("never reads a school id from the form", () => {
    expect(parseLesson(lesson({ school_id: ID.cls, schoolId: ID.cls }))).not.toHaveProperty("school_id");
    expect(parseLesson(lesson({ schoolId: ID.cls }))).not.toHaveProperty("schoolId");
  });
  it.each([
    ["weekday 0", { weekday: "0" }], ["weekday 8", { weekday: "8" }], ["weekday text", { weekday: "mon" }],
    ["weekday decimal", { weekday: "2.5" }], ["bad class id", { classId: "x" }], ["bad term id", { termId: "1 or 1=1" }],
    ["bad period id", { periodId: "" }], ["bad subject id", { subjectId: "" }], ["bad teacher id", { teacherId: "nope" }],
    ["room too long", { room: "r".repeat(51) }],
  ])("refuses %s", (_name, o) => {
    expect(parseLesson(lesson(o))).toBeNull();
  });
});

describe("parsePeriod", () => {
  const period = (o: Record<string, string> = {}) => form({ name: " Lesson 1 ", starts_at: "08:00", ends_at: "08:40", sort_order: "1", ...o });
  it("reads a lesson time", () => {
    expect(parsePeriod(period())).toEqual({ name: "Lesson 1", starts_at: "08:00", ends_at: "08:40", sort_order: 1 });
  });
  it("accepts seconds from some browsers", () => {
    expect(parsePeriod(period({ starts_at: "08:00:00", ends_at: "08:40:00" }))).toMatchObject({ starts_at: "08:00", ends_at: "08:40" });
  });
  it.each([
    ["no name", { name: "  " }], ["long name", { name: "n".repeat(51) }], ["end before start", { ends_at: "07:59" }],
    ["same start and end", { ends_at: "08:00" }], ["bad time", { starts_at: "8 am" }], ["hour 24", { ends_at: "24:00" }],
    ["order below 0", { sort_order: "-1" }], ["order above 50", { sort_order: "51" }], ["order missing", { sort_order: "" }],
  ])("refuses %s", (_name, o) => {
    expect(parsePeriod(period(o))).toBeNull();
  });
});

describe("lessonError", () => {
  it("no error: null", () => {
    expect(lessonError(null)).toBeNull();
  });
  it("the teacher is already in another class at that time", () => {
    expect(lessonError({ code: "23505", message: 'duplicate key value violates unique constraint "timetable_entries_teacher_slot"' })).toBe("teacher_busy");
  });
  it("the class already has a lesson at that time", () => {
    expect(lessonError({ code: "23505", message: "duplicate key value violates unique constraint \"timetable_entries_class_id_term_id_weekday_period_id_key\"" })).toBe("slot_taken");
  });
  it("an archived year is read only", () => {
    expect(lessonError({ code: "42501", message: "this school year is archived and read only" })).toBe("archived");
  });
  it("anything else refused is forbidden, a bad reference is invalid input", () => {
    expect(lessonError({ code: "42501", message: "new row violates row-level security policy" })).toBe("forbidden");
    expect(lessonError({ code: "23503", message: "x" })).toBe("invalid_input");
    expect(lessonError({ code: "23514", message: "x" })).toBe("invalid_input");
    expect(lessonError({ code: "XX000" })).toBe("forbidden");
  });
});
