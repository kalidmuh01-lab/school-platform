"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export type MenuLink = { href: string; label: string };

/** Phone menu for the platform website: a real button with aria-expanded; Escape closes it. */
export function MobileMenu({ links, demo, openLabel, closeLabel, navLabel, extra }: {
  links: MenuLink[];
  demo: MenuLink;
  openLabel: string;
  closeLabel: string;
  navLabel: string;
  /** Shown under the links (the EN/SO switch). */
  extra?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={open ? closeLabel : openLabel}
        onClick={() => setOpen((v) => !v)}
        className="flex size-10 items-center justify-center rounded-full border-[1.5px] border-white/35 text-white"
      >
        <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
          <path d={open ? "M6 6l12 12M18 6 6 18" : "M4 7h16M4 12h16M4 17h16"} />
        </svg>
      </button>
      <nav id={id} aria-label={navLabel} hidden={!open} className="absolute inset-x-0 top-full z-30 border-t border-white/10 bg-hero px-5 pt-2 pb-5 shadow-2xl">
        <ul className="flex flex-col">
          {links.map((l) => (
            <li key={l.href} className="border-b border-white/10">
              <a href={l.href} onClick={() => setOpen(false)} className="block py-3.5 text-base font-semibold text-white no-underline">
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        {extra && <div className="mt-4">{extra}</div>}
        <a href={demo.href} className="mt-4 block rounded-full bg-gold py-3.5 text-center text-base font-extrabold text-hero no-underline">
          {demo.label}
        </a>
      </nav>
    </>
  );
}
