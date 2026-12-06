import { afterEach, describe, expect, it, vi } from "vitest";
import { demoHref } from "@/components/marketing/config";
import { WHATSAPP_CHAT_OPEN, WHATSAPP_PREFIX, normalizeWhatsAppNumber, whatsappHref } from "@/lib/whatsapp";
import en from "@/i18n/en.json";
import so from "@/i18n/so.json";

describe("normalizeWhatsAppNumber", () => {
  it("accepts international formats and returns digits only", () => {
    expect(normalizeWhatsAppNumber("+254 712 345 678")).toBe("254712345678");
    expect(normalizeWhatsAppNumber("00254-712-345678")).toBe("254712345678");
    expect(normalizeWhatsAppNumber("254712345678")).toBe("254712345678");
  });
  it("rejects empty, too short, letters and a leading 0", () => {
    for (const bad of [undefined, null, "", "  ", "1234", "0712345678", "25471234567890123", "2547abc45678", "https://evil.example"]) {
      expect(normalizeWhatsAppNumber(bad)).toBeNull();
    }
  });
});

describe("whatsappHref", () => {
  it("is null without a number", () => {
    expect(whatsappHref("hi", null)).toBeNull();
  });
  it("builds a wa.me link with the platform prefix, url-encoded", () => {
    const href = whatsappHref("Hi & more?", "254712345678")!;
    const url = new URL(href);
    expect(url.origin).toBe("https://wa.me");
    expect(url.pathname).toBe("/254712345678");
    expect(url.searchParams.get("text")).toBe(`${WHATSAPP_PREFIX} Hi & more?`);
  });
  it("does not double the prefix", () => {
    const url = new URL(whatsappHref(`${WHATSAPP_PREFIX} hi`, "254712345678")!);
    expect(url.searchParams.get("text")).toBe(`${WHATSAPP_PREFIX} hi`);
  });
});

describe("demoHref", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("falls back to e-mail when WHATSAPP_NUMBER is not set", () => {
    vi.stubEnv("WHATSAPP_NUMBER", "");
    expect(demoHref("darilmi.com", en.marketing.whatsapp.demoMessage)).toBe("mailto:kalid.automations@gmail.com");
  });
  it("falls back to e-mail when WHATSAPP_NUMBER is invalid", () => {
    vi.stubEnv("WHATSAPP_NUMBER", "not-a-number");
    expect(demoHref("darilmi.com", en.marketing.whatsapp.demoMessage)).toBe("mailto:kalid.automations@gmail.com");
  });
  it("stays e-mail while the WhatsApp chat is closed, even with a number set", () => {
    vi.stubEnv("WHATSAPP_NUMBER", "+254 712 345 678");
    expect(WHATSAPP_CHAT_OPEN).toBe(false);
    expect(demoHref("darilmi.com", so.marketing.whatsapp.demoMessage)).toBe("mailto:kalid.automations@gmail.com");
  });
  it("has a coming-soon text in both languages", () => {
    expect(en.marketing.whatsapp.comingSoon).toContain("{email}");
    expect(so.marketing.whatsapp.comingSoon).toContain("{email}");
  });
});
