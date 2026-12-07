import { describe, expect, it } from "vitest";
import {
  inviteRedirect, nextStatus, parseCreateSchool, schoolHostname, schoolInviteRedirect, slugFromName, SLUG,
} from "@/lib/platform";

describe("slugFromName", () => {
  it("makes a lowercase, dash-separated slug", () => {
    expect(slugFromName("  Alpha Academy (Large) ")).toBe("alpha-academy-large");
    expect(slugFromName("Shule ya Msingi Kibera")).toBe("shule-ya-msingi-kibera");
  });
  it("drops accents and other characters and caps the length", () => {
    expect(slugFromName("École Ñandú!!")).toBe("ecole-nandu");
    expect(slugFromName("x".repeat(80)).length).toBeLessThanOrEqual(40);
  });
});

describe("SLUG", () => {
  it("matches the database rule", () => {
    for (const ok of ["ab", "alpha", "alpha-2", "a1-b2-c3"]) expect(SLUG.test(ok)).toBe(true);
    for (const bad of ["a", "-a", "a-", "a--b", "Alpha", "a_b", "admin", "www", "api"]) expect(SLUG.test(bad)).toBe(false);
  });
});

describe("schoolHostname", () => {
  it("is slug + platform root domain, lowercase, without port", () => {
    expect(schoolHostname("alpha", "Localhost:3000")).toBe("alpha.localhost");
    expect(schoolHostname("zulu", "schools.example")).toBe("zulu.schools.example");
  });
});

describe("inviteRedirect", () => {
  it("sends the invite back to the school's own domain, keeping the dev port", () => {
    expect(inviteRedirect("zulu.localhost", "admin.localhost:3000")).toBe("http://zulu.localhost:3000/auth/confirm");
    expect(inviteRedirect("zulu.schools.example", "admin.schools.example")).toBe("https://zulu.schools.example/auth/confirm");
  });
});

describe("schoolInviteRedirect (fix 5)", () => {
  it("builds the link from the school's slug and the platform domain", () => {
    expect(schoolInviteRedirect("alpha", "schools.example", "alpha.schools.example")).toBe("https://alpha.schools.example/auth/confirm");
    expect(schoolInviteRedirect("alpha", "localhost", "alpha.localhost:3000")).toBe("http://alpha.localhost:3000/auth/confirm");
  });
  it("never takes the host of the link from the request", () => {
    for (const forged of ["evil.example", "evil.example:443", "alpha.schools.example.evil.example", ""]) {
      expect(schoolInviteRedirect("alpha", "schools.example", forged)).toBe("https://alpha.schools.example/auth/confirm");
    }
  });
});

describe("parseCreateSchool", () => {
  const form = (o: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(o)) f.set(k, v);
    return f;
  };
  it("accepts a valid form", () => {
    expect(parseCreateSchool(form({ name: "Zulu Primary", slug: "zulu", template: "kenya_cbc", locale: "so" })))
      .toEqual({ name: "Zulu Primary", slug: "zulu", template: "kenya_cbc", locale: "so" });
  });
  it("makes the slug from the name when it is empty", () => {
    expect(parseCreateSchool(form({ name: "Zulu Primary", slug: "", template: "blank", locale: "en" }))?.slug).toBe("zulu-primary");
  });
  it("refuses bad input", () => {
    expect(parseCreateSchool(form({ name: "Z", slug: "zulu", template: "blank", locale: "en" }))).toBeNull();
    expect(parseCreateSchool(form({ name: "Zulu", slug: "Zu Lu", template: "blank", locale: "en" }))).toBeNull();
    expect(parseCreateSchool(form({ name: "Zulu", slug: "zulu", template: "other", locale: "en" }))).toBeNull();
    expect(parseCreateSchool(form({ name: "Zulu", slug: "zulu", template: "blank", locale: "fr" }))).toBeNull();
    expect(parseCreateSchool(form({ name: "Zulu", slug: "admin", template: "blank", locale: "en" }))).toBeNull();
  });
});

describe("nextStatus", () => {
  it("allows only the planned moves", () => {
    expect(nextStatus("active", "suspend")).toBe("suspended");
    expect(nextStatus("suspended", "reactivate")).toBe("active");
    expect(nextStatus("leaving", "reactivate")).toBe("active");
    expect(nextStatus("active", "request_deletion")).toBe("leaving");
    expect(nextStatus("suspended", "request_deletion")).toBe("leaving");
  });
  it("refuses everything else", () => {
    expect(nextStatus("active", "reactivate")).toBeNull();
    expect(nextStatus("leaving", "suspend")).toBeNull();
    expect(nextStatus("leaving", "request_deletion")).toBeNull();
    expect(nextStatus("deleted", "reactivate")).toBeNull();
    expect(nextStatus("active", "delete")).toBeNull();
  });
});
