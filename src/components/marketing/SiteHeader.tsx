import Link from "next/link";
import { getDictionary, type Dictionary } from "@/i18n";
import { LangSwitch } from "@/components/LangSwitch";
import { HeaderLogo } from "./Brand";
import { demoHref } from "./config";
import { MobileMenu, type MenuLink } from "./MobileMenu";

/** Links of the platform website. Features and For madrasas are anchors on the start page. */
export function siteLinks(t: Dictionary): MenuLink[] {
  const n = t.marketing.nav;
  return [
    { href: "/#features", label: n.features },
    { href: "/#madrasas", label: n.madrasas },
    { href: "/pricing", label: n.pricing },
    { href: "/login", label: n.help },
  ];
}

/**
 * Header on the dark hero of the platform website (start page, pricing, find your school).
 * It lies over the top of the hero (absolute), so the hero glow runs behind it and the page's
 * <main> can start right after it; the hero leaves room with pt-[72px] lg:pt-[84px].
 */
export function SiteHeader({ t, rootDomain }: { t: Dictionary; rootDomain: string }) {
  const n = t.marketing.nav;
  const links = siteLinks(t);
  const demo = { href: demoHref(rootDomain, t.marketing.whatsapp.demoMessage), label: n.bookDemo };
  // The page already picked its language (cookie or ?lang=); the dictionaries are shared objects.
  const current = t === getDictionary("so") ? "so" : "en";
  const lang = (cls: string) => <LangSwitch dark current={current} label={t.nav.language} className={cls} />;
  return (
    <header className="absolute inset-x-0 top-0 z-20 border-b border-white/8">
      <div className="mx-auto flex h-[72px] w-full max-w-[75rem] items-center justify-between gap-6 px-5 sm:px-8 lg:h-[84px] xl:px-0">
        <HeaderLogo name={t.app.title} />
        <nav aria-label={n.main} className="hidden lg:block">
          <ul className="flex items-center gap-10">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="text-base font-semibold text-hero-fg no-underline hover:text-white">{l.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2.5 lg:gap-3.5">
          {lang("hidden lg:inline-flex")}
          <Link href="/login" className="rounded-full border-[1.5px] border-white/35 bg-transparent px-3.5 py-2 text-sm font-bold text-white no-underline hover:border-white lg:px-[22px] lg:py-[11px] lg:text-base">
            {n.logIn}
          </Link>
          <a href={demo.href} className="hidden rounded-full bg-gold px-6 py-3 text-base font-extrabold text-hero no-underline hover:bg-gold-light lg:inline-block">
            {demo.label}
          </a>
          <div className="lg:hidden">
            <MobileMenu links={links} demo={demo} openLabel={n.openMenu} closeLabel={n.closeMenu} navLabel={n.main} extra={lang("inline-flex")} />
          </div>
        </div>
      </div>
    </header>
  );
}
