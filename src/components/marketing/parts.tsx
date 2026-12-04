import type { ReactNode } from "react";

/** Gold pill button (on dark and petrol backgrounds). */
export const goldButton =
  "inline-block rounded-full bg-gold px-8 py-4 text-center text-[17px] font-extrabold text-hero no-underline hover:bg-gold-light lg:text-lg";
/** Outline pill button on dark backgrounds. */
export const ghostButton =
  "inline-block rounded-full border-[1.5px] border-white/40 bg-transparent px-7 py-[15px] text-center text-base font-bold text-white no-underline hover:border-white lg:text-lg";

/** Small upper-case line with a gold dot, above a hero title. */
export function HeroEyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <p className={`flex items-center gap-2 text-xs font-bold tracking-[1.5px] text-hero-fg uppercase lg:gap-2.5 lg:text-sm lg:tracking-[2px] ${className}`}>
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-gold lg:size-[9px]" />
      {children}
    </p>
  );
}

/** Small upper-case petrol line above a section title on the cream page. */
export function SectionEyebrow({ children }: { children: ReactNode }) {
  return <p className="text-xs font-extrabold tracking-[1.5px] text-primary uppercase lg:text-sm lg:tracking-[2px]">{children}</p>;
}

/** Check mark for feature lists. Decorative: the text beside it says it all. */
export function Check({ className = "text-green-800" }: { className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" className={`mt-0.5 size-5 shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}
