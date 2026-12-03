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
            className="rail-link group flex shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-2 py-2 text-[11px] font-medium leading-tight text-white/80 hover:bg-white/10 hover:text-white aria-[current=page]:bg-white aria-[current=page]:text-[color:var(--color-navy)] md:w-[4.5rem] md:py-2.5">
            <Icon name={it.icon} className="size-6" />
            <span className="max-w-[4.5rem] truncate text-center">{it.label}</span>
          </Link>
        );
      })}
    </>
  );
}
