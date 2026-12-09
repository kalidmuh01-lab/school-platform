import Link from "next/link";
import type { ReactNode } from "react";

/**
 * "‹ Back" at the top of a page. The text stays small, but the tap area is at least 44 px tall
 * (WCAG 2.5.5) so it is easy to hit with a thumb on a phone. The arrow is decorative.
 */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="-mx-2 -my-2 inline-flex min-h-11 items-center gap-1 self-start rounded-full px-2 text-sm font-bold text-primary-dark hover:underline">
      <span aria-hidden="true">‹</span>{children}
    </Link>
  );
}
