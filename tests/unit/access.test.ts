import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { decidePlatformAccess, decideSchoolAccess, requireMfaFromEnv, toAal, type Role } from "@/lib/access";

const base = { schoolStatus: "active", aal: "aal1" as const, hasVerifiedFactor: false };

describe("decideSchoolAccess", () => {
  it("lets a teacher or parent in without MFA", () => {
    expect(decideSchoolAccess({ ...base, roles: ["teacher"] })).toEqual({ ok: true, roles: ["teacher"] });
    expect(decideSchoolAccess({ ...base, roles: ["parent"] })).toEqual({ ok: true, roles: ["parent"] });
  });
  it("refuses users without a membership in this school", () => {
    expect(decideSchoolAccess({ ...base, roles: [] })).toEqual({ ok: false, reason: "no_membership" });
  });
  it("refuses everyone in a suspended or deleted school", () => {
    for (const status of ["suspended", "deleted", "weird"]) {
      expect(decideSchoolAccess({ ...base, schoolStatus: status, roles: ["school_admin"], aal: "aal2", hasVerifiedFactor: true }))
        .toEqual({ ok: false, reason: "school_suspended" });
    }
  });
  it("keeps access while a school is leaving (data export)", () => {
    expect(decideSchoolAccess({ ...base, schoolStatus: "leaving", roles: ["teacher"] }).ok).toBe(true);
  });
  it("requires admins to enroll and then verify MFA", () => {
    expect(decideSchoolAccess({ ...base, roles: ["school_admin"] })).toEqual({ ok: false, reason: "mfa_enroll" });
    expect(decideSchoolAccess({ ...base, roles: ["school_admin"], hasVerifiedFactor: true })).toEqual({ ok: false, reason: "mfa_verify" });
    expect(decideSchoolAccess({ ...base, roles: ["school_admin", "parent"], aal: "aal2", hasVerifiedFactor: true }).ok).toBe(true);
  });
  it("never lets an admin in without aal2 (property)", () => {
    const role = fc.constantFrom<Role>("school_admin", "teacher", "parent");
    fc.assert(fc.property(
      fc.array(role, { maxLength: 4 }), fc.constantFrom("active", "leaving", "suspended", "deleted"),
      fc.constantFrom("aal1" as const, "aal2" as const), fc.boolean(),
      (roles, schoolStatus, aal, hasVerifiedFactor) => {
        const d = decideSchoolAccess({ roles, schoolStatus, aal, hasVerifiedFactor });
        if (d.ok) {
          expect(roles.length).toBeGreaterThan(0);
          expect(["active", "leaving"]).toContain(schoolStatus);
          if (roles.includes("school_admin")) expect(aal).toBe("aal2");
        }
      }));
  });
});

describe("decidePlatformAccess", () => {
  it("is only for super admins with MFA", () => {
    expect(decidePlatformAccess({ isSuperAdmin: false, aal: "aal2", hasVerifiedFactor: true })).toEqual({ ok: false, reason: "no_membership" });
    expect(decidePlatformAccess({ isSuperAdmin: true, aal: "aal1", hasVerifiedFactor: false })).toEqual({ ok: false, reason: "mfa_enroll" });
    expect(decidePlatformAccess({ isSuperAdmin: true, aal: "aal1", hasVerifiedFactor: true })).toEqual({ ok: false, reason: "mfa_verify" });
    expect(decidePlatformAccess({ isSuperAdmin: true, aal: "aal2", hasVerifiedFactor: true })).toEqual({ ok: true });
  });
});

describe("toAal", () => {
  it("treats anything but aal2 as aal1", () => {
    expect(toAal("aal2")).toBe("aal2");
    expect(toAal("aal3")).toBe("aal1");
    expect(toAal(undefined)).toBe("aal1");
  });
});

describe("MFA switch", () => {
  it("is on unless set to exactly false", () => {
    expect(requireMfaFromEnv(undefined)).toBe(true);
    expect(requireMfaFromEnv("")).toBe(true);
    expect(requireMfaFromEnv("no")).toBe(true);
    expect(requireMfaFromEnv("false")).toBe(false);
  });
  it("lets an admin in without MFA only when switched off", () => {
    expect(decideSchoolAccess({ ...base, roles: ["school_admin"] })).toEqual({ ok: false, reason: "mfa_enroll" });
    expect(decideSchoolAccess({ ...base, roles: ["school_admin"], requireMfa: false })).toEqual({ ok: true, roles: ["school_admin"] });
    expect(decidePlatformAccess({ isSuperAdmin: true, aal: "aal1", hasVerifiedFactor: false, requireMfa: false })).toEqual({ ok: true });
    expect(decidePlatformAccess({ isSuperAdmin: false, aal: "aal1", hasVerifiedFactor: false, requireMfa: false }).ok).toBe(false);
  });
});
