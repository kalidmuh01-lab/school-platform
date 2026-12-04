"use client";

import { useRouter } from "next/navigation";
import type { Locale } from "@/i18n";
import { LANG_COOKIE } from "@/lib/tenant";

/** EN | SO switch. Saves the choice in a cookie for a year and re-renders the page in that language. */
export function LangSwitch({ current, label, className = "" }: { current: Locale; label: string; className?: string }) {
  const router = useRouter();
  const pick = (l: Locale) => {
    const secure = location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax${secure}`;
    router.refresh();
  };
  return (
    <div role="group" aria-label={label} className={`shrink-0 rounded-full border-2 border-slate-200 bg-white p-0.5 ${className}`}>
      {(["en", "so"] as const).map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={current === l} onClick={() => pick(l)}
          className="min-h-11 min-w-11 rounded-full px-3 text-sm font-bold text-slate-600 aria-pressed:bg-primary aria-pressed:text-white">
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
