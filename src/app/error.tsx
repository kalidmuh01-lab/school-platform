"use client";

import { AppErrorScreen } from "@/components/AppErrorScreen";

/** Unexpected error inside a page: friendly message in the page's language, menu stays. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <AppErrorScreen digest={error.digest} reset={reset} />;
}
