import { NextResponse, type NextRequest } from "next/server";
import { requestHost } from "@/lib/host";
import { createClient } from "@/lib/supabase/server";

/**
 * Sign in with a plain form POST (not a server action), so every following redirect
 * (/dashboard -> /mfa or /logout -> /login?error=...) is a real browser request and the
 * session cookies are set or cleared in the browser. The school is checked by /dashboard.
 */
const go = (path: string) => new NextResponse(null, { status: 303, headers: { location: path } });

export async function POST(request: NextRequest) {
  // Login CSRF: the form must be posted from the same host.
  const origin = request.headers.get("origin");
  let originHost = "";
  try { originHost = origin ? new URL(origin).hostname : ""; } catch { originHost = ""; }
  if (!originHost || originHost !== requestHost(request.headers)) return go("/login?error=invalid");

  const form = await request.formData().catch(() => null);
  const email = String(form?.get("email") ?? "").trim().toLowerCase();
  const password = String(form?.get("password") ?? "");
  if (!email || !password || email.length > 320 || password.length > 200) return go("/login?error=invalid");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return go("/login?error=invalid");
  // Existing accounts invited to another school accept on their next sign-in.
  await supabase.rpc("accept_my_invitations");
  return go("/dashboard");
}
