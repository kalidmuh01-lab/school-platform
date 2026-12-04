"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type en from "@/i18n/en.json";
import { BrandMark } from "@/components/Icon";

type Strings = typeof en.appError;
type Text = { main: Strings; second: Strings | null };

// The dictionaries are loaded only when an error is shown. A static import would put both
// whole translation files into the JavaScript of every page (the bundler does not trim JSON).
const load = (locale: "en" | "sw"): Promise<Strings> =>
  (locale === "sw" ? import("@/i18n/sw.json") : import("@/i18n/en.json")).then((m) => m.default.appError);

/**
 * Friendly error screen for app/error.tsx and app/global-error.tsx. The real error is already
 * written to the internal error log on the server (src/instrumentation.ts); the person only sees a
 * short message, a retry button and the error code (digest) to tell the school or support.
 * `both`: English with the second language under it (global-error has no page language).
 */
export function AppErrorScreen({ digest, reset, both = false }: { digest?: string; reset: () => void; both?: boolean }) {
  const [text, setText] = useState<Text | null>(null);

  useEffect(() => {
    let live = true;
    // Language of the page the error happened on (set by the root layout).
    const locale = !both && document.documentElement.lang === "sw" ? "sw" : "en";
    Promise.all([load(locale), both ? load("sw") : Promise.resolve(null)])
      .then(([main, second]) => { if (live) setText({ main, second }); })
      .catch(() => { /* chunk could not load: the retry button below still works */ });
    return () => { live = false; };
  }, [both]);

  const main = text?.main;
  const second = text?.second;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-6 py-10 sm:px-10">
      <BrandMark className="size-12" />
      {main && (
        <div role="alert" className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold">{main.title}</h1>
          <p className="text-slate-700">{main.body}</p>
          {second && (
            <div lang="so" className="flex flex-col gap-1 pt-1">
              <p className="font-semibold text-slate-700">{second.title}</p>
              <p className="text-slate-600">{second.body}</p>
            </div>
          )}
        </div>
      )}
      <div className="flex flex-col gap-3 sm:flex-row">
        <button type="button" onClick={reset}
          className="min-h-11 rounded bg-primary px-4 py-2.5 font-medium text-white hover:bg-primary-dark">
          {main ? `${main.retry}${second ? ` / ${second.retry}` : ""}` : "↻"}
        </button>
        {main && (
          <Link href="/" className="rounded border border-slate-300 bg-white px-4 py-2.5 text-center font-medium text-slate-800 hover:bg-slate-50">
            {main.home}{second ? ` / ${second.home}` : ""}
          </Link>
        )}
      </div>
      {main && digest && <p className="text-sm text-slate-600">{main.code.replace("{code}", digest)}</p>}
    </main>
  );
}
