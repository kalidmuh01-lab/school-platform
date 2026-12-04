"use client";

import { useRouter } from "next/navigation";
import type { Locale } from "@/i18n";
import { LANG_COOKIE } from "@/lib/tenant";

/** Remembers the choice for a year (read by getTenant on the server). */
function saveChoice(l: Locale) {
  const secure = location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax${secure}`;
}

/** EN | SO switch. Saves the choice in a cookie for a year and re-renders the page in that language. */
export function LangSwitch({ current, label, className = "", dark = false }: { current: Locale; label: string; className?: string; dark?: boolean }) {
  const router = useRouter();
  const pick = (l: Locale) => {
    saveChoice(l);
    // A ?lang= in the address wins over the cookie (legal and member pages), so drop it.
    const url = new URL(location.href);
    if (url.searchParams.has("lang")) {
      url.searchParams.delete("lang");
      location.assign(url.toString());
    } else {
      router.refresh();
    }
  };
  return (
    <div role="group" aria-label={label} className={`shrink-0 rounded-full border-2 p-0.5 ${dark ? "border-white/35" : "border-slate-200 bg-white"} ${className}`}>
      {(["en", "so"] as const).map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={current === l} onClick={() => pick(l)}
          className={`min-h-11 min-w-11 rounded-full px-3 text-sm font-bold ${dark ? "text-white aria-pressed:bg-gold aria-pressed:text-hero" : "text-slate-600 aria-pressed:bg-primary aria-pressed:text-white"}`}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
