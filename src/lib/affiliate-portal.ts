/**
 * Form parsing for the affiliate portal: the public "become a member" form and the school leads
 * an affiliate registers. The same limits are checked again in the database (CHECK constraints).
 */
import { AttemptLimiter } from "@/lib/attempt-limit";

export const LEAD_STATUSES = ["new", "contacted", "demo", "won", "lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export type ApplicationInput = {
  p_full_name: string;
  p_email: string;
  p_phone: string | null;
  p_region: string | null;
  p_pitch: string | null;
  p_locale: "en" | "so";
};

export type LeadInput = {
  school_name: string;
  town: string;
  contact_name: string | null;
  contact_role: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  student_count: number | null;
  note: string | null;
};

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE = /^\+?[0-9 ]{6,20}$/;

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

/** "" -> null; too long or too short -> undefined (invalid). */
function optional(form: FormData, key: string, min: number, max: number): string | null | undefined {
  const v = text(form, key);
  if (v === "") return null;
  return v.length >= min && v.length <= max ? v : undefined;
}

function phone(form: FormData, key: string): string | null | undefined {
  const v = optional(form, key, 6, 20);
  return v === undefined || (v !== null && !PHONE.test(v)) ? undefined : v;
}

function email(form: FormData, key: string, required: boolean): string | null | undefined {
  const v = optional(form, key, 3, 320);
  if (v === null) return required ? undefined : null;
  return v === undefined || !EMAIL.test(v) ? undefined : v.toLowerCase();
}

/** The hidden "website" field is a trap for bots: people never see or fill it. */
export function isBot(form: FormData): boolean {
  return text(form, "website") !== "";
}

export function parseApplicationForm(form: FormData): ApplicationInput | null {
  const p_full_name = text(form, "full_name");
  if (p_full_name.length < 2 || p_full_name.length > 200) return null;
  const p_email = email(form, "email", true);
  const p_phone = phone(form, "phone");
  const p_region = optional(form, "region", 1, 120);
  const p_pitch = optional(form, "pitch", 1, 1000);
  if (!p_email || p_phone === undefined || p_region === undefined || p_pitch === undefined) return null;
  // Must accept the affiliate terms.
  if (form.get("terms") !== "yes") return null;
  const p_locale = form.get("locale") === "so" ? "so" : "en";
  return { p_full_name, p_email, p_phone, p_region, p_pitch, p_locale };
}

export function parseLeadForm(form: FormData): LeadInput | null {
  const school_name = text(form, "school_name");
  const town = text(form, "town");
  if (school_name.length < 2 || school_name.length > 200 || town.length < 2 || town.length > 120) return null;
  const contact_name = optional(form, "contact_name", 2, 200);
  const contact_role = optional(form, "contact_role", 1, 80);
  const contact_phone = phone(form, "contact_phone");
  const contact_email = email(form, "contact_email", false);
  const note = optional(form, "note", 1, 1000);
  const countRaw = text(form, "student_count");
  let student_count: number | null = null;
  if (countRaw !== "") {
    if (!/^\d{1,5}$/.test(countRaw)) return null;
    student_count = Number(countRaw);
    if (student_count < 1 || student_count > 20000) return null;
  }
  if ([contact_name, contact_role, contact_phone, contact_email, note].some((v) => v === undefined)) return null;
  return {
    school_name, town, student_count,
    contact_name: contact_name ?? null,
    contact_role: contact_role ?? null,
    contact_phone: contact_phone ?? null,
    contact_email: contact_email ?? null,
    note: note ?? null,
  };
}

export function isLeadStatus(v: string): v is LeadStatus {
  return (LEAD_STATUSES as readonly string[]).includes(v);
}

/**
 * Public form: at most 5 applications per IP per hour in this server's memory (the database also
 * limits per email and in total). Same limits of an in-memory counter as the login limiter.
 */
export const applyLimiter = new AttemptLimiter({ perKey: 5, perEmail: 5, perIp: 5, windowMs: 60 * 60 * 1000, maxEntries: 20_000 });
