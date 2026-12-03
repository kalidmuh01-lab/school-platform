import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Internal error log (owner step 5). Records unexpected errors from server actions and routes
 * in public.error_log through public.log_error, with the caller's own session (RLS applies,
 * no service role). Only a super admin with MFA can read the table. Never sends data anywhere else.
 *
 * No secrets or personal data: only a source name, an error code and a cleaned short message.
 */

const MAX_MESSAGE = 300;

/** Removes emails, tokens, keys, URLs with query strings, long numbers and quoted values. */
export function cleanErrorMessage(input: unknown): string {
  let s = typeof input === "string" ? input : input instanceof Error ? input.message : "";
  s = s
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)?/g, "[token]")
    .replace(/\b(bearer|basic)\s+\S+/gi, "$1 [secret]")
    .replace(/\b(key|apikey|api_key|token|secret|password|passwd|pwd|authorization|cookie)\b\s*[=:]\s*\S+/gi, "$1=[secret]")
    .replace(/\b(sk|pk|sb|ghp|gho|github_pat|xox[a-z])[-_][A-Za-z0-9_-]{8,}/g, "[secret]")
    .replace(/https?:\/\/\S+/g, (u) => u.split(/[?#]/)[0] ?? u)
    .replace(/"[^"]*"|'[^']*'|“[^”]*”/g, "[value]")
    .replace(/\(([^()]*)\)=\(([^()]*)\)/g, "($1)=([value])")
    .replace(/\+?\d[\d\s-]{5,}\d/g, "[number]")
    .replace(/\s+/g, " ")
    .trim();
  if (!s) s = "unknown error";
  return s.length > MAX_MESSAGE ? `${s.slice(0, MAX_MESSAGE - 3)}...` : s;
}

/** A short code if the error carries one (Postgres SQLSTATE, Node code, HTTP status). */
export function errorCode(input: unknown): string | null {
  if (input && typeof input === "object") {
    const o = input as { code?: unknown; status?: unknown; name?: unknown };
    for (const v of [o.code, o.status]) {
      if ((typeof v === "string" || typeof v === "number") && /^[A-Za-z0-9_.-]{1,40}$/.test(String(v))) return String(v);
    }
    if (typeof o.name === "string" && o.name !== "Error" && /^[A-Za-z]{1,40}$/.test(o.name)) return o.name;
  }
  return null;
}

/** "action:students.save", "route:cron/school-deletion": lower case, no spaces. */
export function cleanSource(source: string): string {
  const s = source.toLowerCase().replace(/[^a-z0-9_./:-]+/g, "-").slice(0, 80);
  return s || "unknown";
}

/** Next.js control flow (redirect(), notFound()) is not an error and is never logged. */
export function isControlFlow(err: unknown): boolean {
  const d = (err as { digest?: unknown } | null)?.digest;
  return typeof d === "string" && (d.startsWith("NEXT_REDIRECT") || d.startsWith("NEXT_NOT_FOUND") || d.startsWith("NEXT_HTTP_ERROR_FALLBACK"));
}

/**
 * Logs one error. Never throws and never blocks the caller's own error handling: a failure to
 * log is swallowed (the original error is still shown or returned by the caller).
 * schoolId is the domain's school; the database keeps it only if the caller is a member.
 */
export async function logError(
  supabase: Pick<SupabaseClient, "rpc">,
  source: string,
  err: unknown,
  schoolId?: string | null,
): Promise<void> {
  if (isControlFlow(err)) return;
  const entry = { p_source: cleanSource(source), p_code: errorCode(err), p_message: cleanErrorMessage(err), p_school: schoolId ?? null };
  try {
    const res = await supabase.rpc("log_error", entry);
    // R16: signed-out callers may not write to error_log; their errors go to the server log only.
    if (res?.error) console.error("[error-log]", entry.p_source, entry.p_code ?? "", entry.p_message);
  } catch {
    // Logging must never break the request.
  }
}

/**
 * Wraps a server action body: unexpected errors are logged, then thrown again unchanged so the
 * page's own error handling still works. redirect()/notFound() pass through untouched.
 */
export async function withErrorLog<T>(
  supabase: Pick<SupabaseClient, "rpc">,
  source: string,
  schoolId: string | null | undefined,
  run: () => Promise<T>,
): Promise<T> {
  try {
    return await run();
  } catch (err) {
    await logError(supabase, source, err, schoolId);
    throw err;
  }
}
