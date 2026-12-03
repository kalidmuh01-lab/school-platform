"use client";

import { AppErrorScreen } from "@/components/AppErrorScreen";
import "./globals.css";

/** Error in the root layout itself: replaces the whole page, so it brings its own html and body. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body className="min-h-dvh font-sans text-slate-900 antialiased">
        <AppErrorScreen digest={error.digest} reset={reset} both />
      </body>
    </html>
  );
}
