/**
 * Values of the public platform website that the owner changes in one place.
 * Display only: there is no payment code anywhere in the app.
 */

import { whatsappHref } from "@/lib/whatsapp";

/** "Book a demo" and "Talk to us" write to this mailbox at the platform's root domain (PLATFORM_ROOT_DOMAIN). */
export const DEMO_MAILBOX = "demo";

/** "Book a demo": WhatsApp (prefilled demo message) when WHATSAPP_NUMBER is set, otherwise e-mail. */
export function demoHref(rootDomain: string, whatsappMessage?: string): string {
  const wa = whatsappMessage ? whatsappHref(whatsappMessage) : null;
  return wa ?? `mailto:${DEMO_MAILBOX}@${rootDomain}`;
}

/** Prices and limits. Texts use {price}, {limit} and {days}, filled in by fillPricing. */
export const PRICING = {
  currency: "USD",
  /** The "School" plan, per student and per month, as shown: "$1". */
  schoolPerStudentMonth: "$1",
  /** The free price shown on the Free plan. */
  free: "$0",
  /** Students allowed on the Free plan. */
  freeStudentLimit: 40,
  /** Length of the free trial of the School plan. */
  trialDays: 14,
} as const;

export function fillPricing(text: string): string {
  return text
    .replaceAll("{price}", PRICING.schoolPerStudentMonth)
    .replaceAll("{limit}", String(PRICING.freeStudentLimit))
    .replaceAll("{days}", String(PRICING.trialDays));
}
