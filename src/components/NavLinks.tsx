"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/Icon";

export type NavItem = { href: string; label: string; icon: IconName };

/** Menu links with the current page marked (aria-current). No list markup on purpose. */
export function NavLinks({ items }: { items: NavItem[] }) {
  const path = usePathname() ?? "";
  return (
    <>
      {items.map((it) => {
        const active = it.href === "/dashboard" ? path === "/dashboard" : path === it.href || path.startsWith(`${it.href}/`);
        return (
          <Link key={it.href} href={it.href} aria-current={active ? "page" : undefined}
            className="rail-link flex min-h-12 min-w-[4.5rem] flex-1 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 aria-[current=page]:bg-primary-tint aria-[current=page]:font-bold aria-[current=page]:text-primary-dark lg:min-h-11 lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-[15px]">
            <Icon name={it.icon} className="size-[22px] shrink-0" />
            <span className="max-w-[5.5rem] truncate text-center lg:max-w-none lg:text-left">{it.label}</span>
          </Link>
        );
      })}
    </>
  );
}
