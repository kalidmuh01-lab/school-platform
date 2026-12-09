import type { Dictionary } from "@/i18n";
import { WHATSAPP_CHAT_OPEN, whatsappHref } from "@/lib/whatsapp";
import { BrandGlyph } from "@/components/Icon";
import { Wordmark } from "./Brand";
import { CONTACT_EMAIL } from "./config";

function WhatsAppLogo() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="currentColor">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z" />
    </svg>
  );
}

const ROUND =
  "inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2";

/**
 * Floating round WhatsApp logo on the public website.
 * Chat closed (WHATSAPP_CHAT_OPEN = false): the logo opens a small static "coming soon" note in brand colours, no link, no JS.
 * Chat open: a wa.me link, rendered only when WHATSAPP_NUMBER is set.
 */
export function WhatsAppButton({ t }: { t: Dictionary }) {
  const w = t.marketing.whatsapp;
  if (!WHATSAPP_CHAT_OPEN) {
    const [before, after = ""] = w.comingSoon.split("{email}");
    return (
      <details data-testid="whatsapp-button" className="group fixed right-4 bottom-4 z-40">
        <summary aria-label={w.label} title={w.label} className={`${ROUND} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
          <WhatsAppLogo />
        </summary>
        <div
          role="status"
          data-testid="whatsapp-note"
          className="absolute right-0 bottom-14 w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-hero p-5 text-hero-fg shadow-2xl ring-1 ring-white/15"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-xl text-white">
              <BrandGlyph className="size-6" />
              <Wordmark name={t.app.title} />
            </span>
            <span className="rounded-full bg-gold px-2.5 py-1 text-xs font-bold whitespace-nowrap text-hero">{w.soon}</span>
          </div>
          <p className="mt-3 text-sm leading-relaxed">
            {before}
            <a href={`mailto:${CONTACT_EMAIL}`} className="inline-block font-bold whitespace-nowrap text-gold-light underline underline-offset-2 hover:text-gold">
              {CONTACT_EMAIL}
            </a>
            {after}
          </p>
          <span aria-hidden="true" className="absolute right-4 -bottom-1.5 size-3 rotate-45 bg-hero" />
        </div>
      </details>
    );
  }
  const href = whatsappHref(w.message);
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" data-testid="whatsapp-button" aria-label={w.label} title={w.label} className={`fixed right-4 bottom-4 z-40 ${ROUND}`}>
      <WhatsAppLogo />
    </a>
  );
}
