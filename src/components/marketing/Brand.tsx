import Link from "next/link";
import { BrandGlyph, BrandMark } from "@/components/Icon";

/** A dotless i with a gold dot, like the dot of the mark. */
function GoldI() {
  return (
    <span className="relative inline-block">
      ı
      <span className="absolute top-[0.07em] left-1/2 -ml-[0.095em] size-[0.19em] rounded-full bg-gold" />
    </span>
  );
}

/**
 * The "darilmi" wordmark with gold dots over both i's. The drawn letters are hidden from screen
 * readers, which read `name` instead. Size and colour come from the parent (font-size, color).
 */
export function Wordmark({ name, className = "" }: { name: string; className?: string }) {
  return (
    <span className={`font-display leading-none font-extrabold tracking-[-0.02em] ${className}`}>
      <span aria-hidden="true">
        dar<GoldI />lm<GoldI />
      </span>
      <span className="sr-only">{name}</span>
    </span>
  );
}

/** Mark without the tile + wordmark, linking to the start page. For dark backgrounds.
 * No aria-label: the link is named by the wordmark (axe label-content-name-mismatch). */
export function HeaderLogo({ name }: { name: string }) {
  return (
    <Link href="/" className="flex items-center gap-[0.35em] text-[24px] text-white no-underline lg:text-[30px]">
      <BrandGlyph className="size-[1.25em]" />
      <Wordmark name={name} />
    </Link>
  );
}

/** Tile mark + wordmark in ink, for the footer on the cream page. */
export function TileLogo({ name }: { name: string }) {
  return (
    <span className="flex items-center gap-2.5 text-[24px] text-slate-900 lg:gap-3.5 lg:text-[30px]">
      <BrandMark className="size-10 lg:size-12" />
      <Wordmark name={name} />
    </span>
  );
}

/** Small "Powered by darilmi" line for school pages. */
export function PoweredBy({ label, name }: { label: string; name: string }) {
  return (
    <p className="flex items-center gap-2 text-sm text-slate-600">
      {label}
      <span className="flex items-center gap-1.5 text-base text-slate-900">
        <BrandGlyph className="size-5" />
        <Wordmark name={name} />
      </span>
    </p>
  );
}
