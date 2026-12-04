import { describe, expect, it } from "vitest";
import { isBot, isLeadStatus, parseApplicationForm, parseLeadForm } from "@/lib/affiliate-portal";

const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const app = { full_name: " Hodan Ali ", email: " Hodan@Example.test ", terms: "yes" };
const lead = { school_name: " Hilaac Primary ", town: " Garissa " };

describe("parseApplicationForm", () => {
  it("accepts name + email + accepted terms, trims and lowers the email", () => {
    expect(parseApplicationForm(form(app))).toEqual({
      p_full_name: "Hodan Ali", p_email: "hodan@example.test", p_phone: null, p_region: null, p_pitch: null, p_locale: "en",
    });
  });
  it("keeps optional fields and the Somali locale", () => {
    const r = parseApplicationForm(form({ ...app, phone: "+252 61 000 0009", region: "Garissa", pitch: "Teacher", locale: "so" }));
    expect(r).toMatchObject({ p_phone: "+252 61 000 0009", p_region: "Garissa", p_pitch: "Teacher", p_locale: "so" });
  });
  it("unknown locale falls back to English", () => {
    expect(parseApplicationForm(form({ ...app, locale: "sw" }))?.p_locale).toBe("en");
  });
  it("refuses missing terms, bad email, bad phone, too long text", () => {
    expect(parseApplicationForm(form({ ...app, terms: "" }))).toBeNull();
    expect(parseApplicationForm(form({ ...app, email: "not-an-email" }))).toBeNull();
    expect(parseApplicationForm(form({ ...app, email: "" }))).toBeNull();
    expect(parseApplicationForm(form({ ...app, phone: "call me" }))).toBeNull();
    expect(parseApplicationForm(form({ ...app, full_name: "X" }))).toBeNull();
    expect(parseApplicationForm(form({ ...app, pitch: "x".repeat(1001) }))).toBeNull();
  });
});

describe("parseLeadForm", () => {
  it("accepts school name + town, everything else optional", () => {
    expect(parseLeadForm(form(lead))).toEqual({
      school_name: "Hilaac Primary", town: "Garissa", student_count: null,
      contact_name: null, contact_role: null, contact_phone: null, contact_email: null, note: null,
    });
  });
  it("parses the student count and lowers the contact email", () => {
    const r = parseLeadForm(form({ ...lead, student_count: "450", contact_email: "Head@School.test", contact_phone: "0700 111 222" }));
    expect(r).toMatchObject({ student_count: 450, contact_email: "head@school.test", contact_phone: "0700 111 222" });
  });
  it("refuses missing town, bad count, bad phone or email", () => {
    expect(parseLeadForm(form({ school_name: "Hilaac" }))).toBeNull();
    for (const c of ["0", "20001", "12.5", "-3", "abc"]) expect(parseLeadForm(form({ ...lead, student_count: c })), c).toBeNull();
    expect(parseLeadForm(form({ ...lead, contact_phone: "abc" }))).toBeNull();
    expect(parseLeadForm(form({ ...lead, contact_email: "nope" }))).toBeNull();
  });
});

describe("helpers", () => {
  it("isBot: only when the hidden field is filled", () => {
    expect(isBot(form({}))).toBe(false);
    expect(isBot(form({ website: "http://spam.test" }))).toBe(true);
  });
  it("isLeadStatus", () => {
    expect(isLeadStatus("won")).toBe(true);
    expect(isLeadStatus("approved")).toBe(false);
  });
});
