import { describe, expect, it } from "vitest";
import {
  PENDING_MAX_AGE_MS, parsePending, pendingFromForm, pendingKey, pendingToForm,
} from "@/lib/offline-attendance";
import { withLocaleChoice, type Tenant } from "@/lib/tenant";

const U = "11111111-0000-0000-0000-000000000023";
const C = "22222222-0000-0000-0000-000000000001";
const S1 = "33333333-0000-0000-0000-000000000001";
const S2 = "33333333-0000-0000-0000-000000000002";
const NOW = 1_800_000_000_000;

function form(entries: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
}

describe("offline attendance", () => {
  it("keeps only ids and valid statuses from the form", () => {
    const p = pendingFromForm(form({ classId: C, date: "2026-12-04", [`s_${S1}`]: "absent", [`s_${S2}`]: "nonsense", s_bad: "present", name: "Amani" }), U, NOW);
    expect(p).toEqual({ v: 1, userId: U, classId: C, date: "2026-12-04", statuses: { [S1]: "absent" }, savedAt: NOW });
    expect(JSON.stringify(p)).not.toContain("Amani");
  });

  it("refuses a form without a valid class or date", () => {
    expect(pendingFromForm(form({ classId: "x", date: "2026-12-04" }), U, NOW)).toBeNull();
    expect(pendingFromForm(form({ classId: C, date: "4/12" }), U, NOW)).toBeNull();
  });

  it("round-trips through storage and back to the form the server expects", () => {
    const p = pendingFromForm(form({ classId: C, date: "2026-12-04", [`s_${S1}`]: "late" }), U, NOW)!;
    const back = parsePending(JSON.stringify(p), U, NOW + 1000)!;
    expect(back).toEqual(p);
    const f = pendingToForm(back);
    expect(f.get("classId")).toBe(C);
    expect(f.get("date")).toBe("2026-12-04");
    expect(f.get(`s_${S1}`)).toBe("late");
  });

  it("drops records of another user, too old, from the future or malformed", () => {
    const p = pendingFromForm(form({ classId: C, date: "2026-12-04", [`s_${S1}`]: "late" }), U, NOW)!;
    const raw = JSON.stringify(p);
    expect(parsePending(raw, "11111111-0000-0000-0000-000000000099", NOW)).toBeNull();
    expect(parsePending(raw, U, NOW + PENDING_MAX_AGE_MS + 1)).toBeNull();
    expect(parsePending(raw, U, NOW - 3_600_000)).toBeNull();
    expect(parsePending("{not json", U, NOW)).toBeNull();
    expect(parsePending(null, U, NOW)).toBeNull();
    const tampered = JSON.parse(raw);
    tampered.statuses = { [S1]: "late", "not-a-uuid": "present", [S2]: "dropped" };
    expect(parsePending(JSON.stringify(tampered), U, NOW)!.statuses).toEqual({ [S1]: "late" });
  });

  it("keys per user, class and day", () => {
    expect(pendingKey(U, C, "2026-12-04")).toBe(`darilmi-attendance:${U}:${C}:2026-12-04`);
  });
});

describe("withLocaleChoice", () => {
  const school: Tenant = { kind: "school", schoolId: "x", slug: "bravo", name: "Bravo", logoPath: null, locale: "so", status: "active" };
  it("uses the person's choice when it is a known locale", () => {
    expect(withLocaleChoice(school, "en")).toMatchObject({ locale: "en" });
    expect(withLocaleChoice(school, "so")).toMatchObject({ locale: "so" });
  });
  it("keeps the school default for no or an unknown choice", () => {
    expect(withLocaleChoice(school, undefined)).toMatchObject({ locale: "so" });
    expect(withLocaleChoice(school, "sw")).toMatchObject({ locale: "so" });
  });
  it("leaves non-school hosts alone", () => {
    expect(withLocaleChoice({ kind: "admin" }, "so")).toEqual({ kind: "admin" });
  });
});

describe("withLocaleChoice on the platform website", () => {
  it("lets a visitor pick Somali; English stays the default", () => {
    expect(withLocaleChoice({ kind: "root" }, "so")).toEqual({ kind: "root", locale: "so" });
    expect(withLocaleChoice({ kind: "root" }, undefined)).toEqual({ kind: "root" });
  });
});
