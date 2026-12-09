"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Pages where a signed-in person must finish one step first (two-step sign-in, a new password). */
const FOCUS_PATHS = ["/mfa", "/set-password"];

/**
 * On those pages the menu would only lead to pages that refuse (or send the person back), so a
 * simple top bar with the school and Sign out is shown instead. Display only: every page still
 * checks access itself.
 */
export function FocusAware({ focus, children }: { focus: ReactNode; children: ReactNode }) {
  const path = usePathname() ?? "";
  return <>{FOCUS_PATHS.includes(path) ? focus : children}</>;
}
