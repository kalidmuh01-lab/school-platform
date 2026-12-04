import Link from "next/link";
import type { Dictionary } from "@/i18n";
import { LegalLinks } from "@/components/legal/LegalLinks";
import { TileLogo } from "./Brand";
import { WhatsAppButton } from "./WhatsAppButton";
import { siteLinks } from "./SiteHeader";

export function SiteFooter({ t }: { t: Dictionary }) {
  const year = String(new Date().getFullYear());
  return (
    <footer className="border-t border-rule">
      <div className="mx-auto flex w-full max-w-[75rem] flex-col gap-6 px-5 py-7 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:py-12 xl:px-0">
        <div className="flex items-center justify-between gap-4 lg:contents">
          <TileLogo name={t.app.title} />
          <p className="text-[13px] text-slate-600 lg:order-last lg:text-[15px]">{t.marketing.footer.copyright.replace("{year}", year)}</p>
        </div>
        <nav aria-label={t.marketing.nav.footer}>
          <ul className="flex flex-wrap gap-x-8 gap-y-2">
            {siteLinks(t).map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="text-[15px] font-bold text-slate-700 no-underline hover:text-primary lg:text-base">{l.label}</Link>
              </li>
            ))}
            <li>
              <Link href="/login" className="text-[15px] font-bold text-slate-700 no-underline hover:text-primary lg:text-base">{t.marketing.nav.logIn}</Link>
            </li>
            <li>
              <Link href="/become-member" className="text-[15px] font-bold text-slate-700 no-underline hover:text-primary lg:text-base">{t.member.nav}</Link>
            </li>
            <li>
              <Link href="/member" className="text-[15px] font-bold text-slate-700 no-underline hover:text-primary lg:text-base">{t.member.login}</Link>
            </li>
          </ul>
        </nav>
      </div>
      <div className="mx-auto w-full max-w-[75rem] px-5 pb-7 sm:px-8 lg:pb-10 xl:px-0">
        <LegalLinks t={t} />
      </div>
      <WhatsAppButton t={t} />
    </footer>
  );
}
