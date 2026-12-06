/**
 * WhatsApp contact for the public platform website.
 * The number comes from WHATSAPP_NUMBER (international format, digits only, e.g. 254712345678).
 * Not set or invalid = no WhatsApp links anywhere; the site falls back to e-mail.
 * Messages start with WHATSAPP_PREFIX so the shared company bot knows the lead came from this platform.
 */
export const WHATSAPP_PREFIX = "Darilmi:";

/**
 * Kayo 2026-12-06: the WhatsApp chat is closed until the app is ready. While false, no wa.me links are made
 * (Book a demo falls back to e-mail) and the floating logo only shows a "coming soon" note. Set to true to reopen.
 */
export const WHATSAPP_CHAT_OPEN = false;

/** Digits only, 8-15 long (E.164 without "+"). Spaces, dashes, "+" and a leading "00" are removed. */
export function normalizeWhatsAppNumber(raw: string | undefined | null): string | null {
  if (!raw) return null;
  let digits = raw.trim().replace(/[\s\-().]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);
  return /^[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

export function whatsappNumber(): string | null {
  if (!WHATSAPP_CHAT_OPEN) return null;
  return normalizeWhatsAppNumber(process.env.WHATSAPP_NUMBER);
}

/** wa.me link with a prefilled message, or null when no valid number is configured. */
export function whatsappHref(message: string, number: string | null = whatsappNumber()): string | null {
  if (!number) return null;
  const text = message.startsWith(WHATSAPP_PREFIX) ? message : `${WHATSAPP_PREFIX} ${message}`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
