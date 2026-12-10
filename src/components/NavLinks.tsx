"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";

export type NavItem = { href: string; label: string; icon: IconName };

const TAB = "flex min-h-12 min-w-16 flex-1 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-2 text-[13px] font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900";
const ACTIVE = "aria-[current=page]:bg-primary-tint aria-[current=page]:font-bold aria-[current=page]:text-primary-dark";

function isActive(path: string, href: string) {
  return href === "/dashboard" ? path === "/dashboard" : path === href || path.startsWith(`${href}/`);
}

/**
 * Menu links with the current page marked (aria-current). No list markup on purpose.
 * With `phoneTabs`, links after that many are hidden in the phone tab bar (they live in MoreMenu)
 * and still shown in the desktop sidebar.
 */
export function NavLinks({ items, phoneTabs }: { items: NavItem[]; phoneTabs?: number }) {
  const path = usePathname() ?? "";
  return (
    <>
      {items.map((it, i) => {
        const phoneHidden = phoneTabs !== undefined && i >= phoneTabs;
        return (
          <Link key={it.href} href={it.href} aria-current={isActive(path, it.href) ? "page" : undefined}
            className={`rail-link ${TAB} ${ACTIVE} ${phoneHidden ? "hidden lg:flex" : ""} lg:min-h-11 lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-[15px]`}>
            <Icon name={it.icon} className="size-[22px] shrink-0" />
            <span className="max-w-[5.5rem] truncate text-center lg:max-w-none lg:text-left">{it.label}</span>
          </Link>
        );
      })}
    </>
  );
}

/**
 * Phones only: the last tab, "More", opens a panel above the tab bar with the links that did not
 * fit and Sign out. Closes on a link, on Escape, on a tap outside and when the page changes.
 */
export function MoreMenu({ items, label, signOut }: { items: NavItem[]; label: string; signOut: string }) {
  const path = usePathname() ?? "";
  // Open for one page only: remembering the path closes the panel when the page changes.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const setOpen = (value: boolean | ((was: boolean) => boolean)) =>
    setOpenOn((prev) => ((typeof value === "function" ? value(prev === path) : value) ? path : null));
  const panelId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const here = items.some((it) => isActive(path, it.href));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpenOn(null); button.current?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="flex flex-1 shrink-0 lg:hidden">
      {open && <div aria-hidden="true" className="fixed inset-0 z-10 bg-slate-900/20" onClick={() => setOpen(false)} />}
      <button ref={button} type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}
        className={`${TAB} w-full ${here || open ? "bg-primary-tint font-bold text-primary-dark" : ""}`}>
        <Icon name="more" className="size-[22px] shrink-0" />
        <span className="whitespace-nowrap">{label}</span>
      </button>
      <div id={panelId} hidden={!open}
        className="fixed inset-x-2 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 rounded-3xl border border-slate-200 bg-white p-2 shadow-lg">
        {items.map((it) => (
          <Link key={it.href} href={it.href} aria-current={isActive(path, it.href) ? "page" : undefined} onClick={() => setOpen(false)}
            className={`flex min-h-12 items-center gap-3 rounded-2xl px-4 text-base font-semibold text-slate-700 hover:bg-slate-50 ${ACTIVE}`}>
            <Icon name={it.icon} className="size-[22px] shrink-0" />
            {it.label}
          </Link>
        ))}
        <form action="/logout" method="post" className="mt-1 border-t border-slate-200 pt-1">
          <button type="submit" className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 text-base font-semibold text-slate-700 hover:bg-slate-50">
            <Icon name="signOut" className="size-[22px] shrink-0" />
            {signOut}
          </button>
        </form>
      </div>
    </div>
  );
}
