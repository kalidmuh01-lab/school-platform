"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * A thin bar at the top of the screen from the moment a link is tapped until the next page is
 * shown, with a "Loading…" status for screen readers. On 3G a page can take seconds; without this
 * nothing on screen changes and people tap again. Browser-only: it never changes what the server
 * sends (no loading boundary, so not-found pages keep their 404 status).
 */
export function NavProgress({ label }: { label: string }) {
  const here = `${usePathname()}?${useSearchParams()}`;
  const current = useRef(here);
  // The page the tap happened on; the bar shows while we are still on it.
  const [from, setFrom] = useState<string | null>(null);
  const loading = from === here;

  useEffect(() => { current.current = here; }, [here]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement) || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      setFrom(current.current);
    };
    const onShow = () => setFrom(null);
    document.addEventListener("click", onClick);
    window.addEventListener("pageshow", onShow);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);

  if (!loading) return null;
  return (
    <>
      <div aria-hidden="true" data-testid="nav-progress" className="nav-progress fixed inset-x-0 top-0 z-50 h-1.5 overflow-hidden bg-primary-tint print:hidden">
        <div className="h-full w-1/3 rounded-full bg-(--color-primary)" />
      </div>
      <p role="status" className="sr-only">{label}</p>
    </>
  );
}
