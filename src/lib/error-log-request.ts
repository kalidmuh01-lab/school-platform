import { createServerClient } from "@supabase/ssr";
import { supabasePublicEnv } from "@/lib/env";
import { requestHost } from "@/lib/host";
import { resolveTenant } from "@/lib/tenant-resolve";
import { logError } from "@/lib/error-log";

type RawHeaders = Record<string, string | string[] | undefined>;

/** Cookies from a raw Cookie header, for a read-only Supabase client. */
export function parseCookieHeader(header: string | undefined): { name: string; value: string }[] {
  if (!header) return [];
  return header
    .split(";")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const i = p.indexOf("=");
      const name = i < 0 ? p : p.slice(0, i);
      const raw = i < 0 ? "" : p.slice(i + 1);
      let value = raw;
      try {
        value = decodeURIComponent(raw);
      } catch {
        // keep raw
      }
      return { name, value };
    })
    .filter((c) => c.name.length > 0);
}

export function toHeaders(raw: RawHeaders): Headers {
  const h = new Headers();
  for (const [k, v] of Object.entries(raw)) {
    if (v === undefined) continue;
    for (const one of Array.isArray(v) ? v : [v]) h.append(k, one);
  }
  return h;
}

/** "action:/import", "route:/api/cron/school-deletion", "render:/students/[id]". */
export function sourceFor(context: { routeType?: string; routePath?: string }): string {
  return `${context.routeType ?? "unknown"}:${context.routePath ?? ""}`;
}

/**
 * Called by Next.js onRequestError for every unexpected error in server actions, route handlers
 * and server components. Uses the caller's own session from the request cookies (read only,
 * RLS applies); the school comes from the host and is kept by the database only for members.
 */
export async function logRequestError(
  err: unknown,
  request: { headers: RawHeaders },
  context: { routeType?: string; routePath?: string },
): Promise<void> {
  try {
    const headers = toHeaders(request.headers);
    const { url, anonKey } = supabasePublicEnv();
    const supabase = createServerClient(url, anonKey, {
      cookies: { getAll: () => parseCookieHeader(headers.get("cookie") ?? undefined), setAll: () => {} },
    });
    let schoolId: string | null = null;
    try {
      const tenant = await resolveTenant(requestHost(headers));
      if (tenant.kind === "school") schoolId = tenant.schoolId;
    } catch {
      // unknown host: log at platform level
    }
    await logError(supabase, sourceFor(context), err, schoolId);
  } catch {
    // Logging must never break the request.
  }
}
