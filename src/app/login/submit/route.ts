import { NextResponse, type NextRequest } from "next/server";
import { clientIp, loginLimiter } from "@/lib/attempt-limit";
import { requestHost } from "@/lib/host";
import { createClient } from "@/lib/supabase/server";
import { getTenant } from "@/lib/tenant-server";
import { throttleAllowed, throttleFail, throttleSucceed } from "@/server/privileged/auth-throttle";

/**
 * Sign in with a plain form POST (not a server action), so every following redirect
 * (/dashboard -> /mfa or /logout -> /login?error=...) is a real browser request and the
 * session cookies are set or cleared in the browser. The school is checked by /dashboard.
 */
const go = (path: string) => new NextResponse(null, { status: 303, headers: { location: path } });

export async function POST(request: NextRequest) {
  // On the platform domain only affiliates sign in (member page); schools sign in on their own host.
  const tenant = await getTenant();
  const home = tenant.kind === "root" ? "/member" : "/dashboard";
  const back = tenant.kind === "root" ? "/member" : "/login";
  // Login CSRF: the form must be posted from the same host.
  const origin = request.headers.get("origin");
  let originHost = "";
  try { originHost = origin ? new URL(origin).hostname : ""; } catch { originHost = ""; }
  if (!originHost || originHost !== requestHost(request.headers)) return go(`${back}?error=invalid`);

  const form = await request.formData().catch(() => null);
  const email = String(form?.get("email") ?? "").trim().toLowerCase();
  const password = String(form?.get("password") ?? "");
  if (!email || !password || email.length > 320 || password.length > 200) return go(`${back}?error=invalid`);
  // R19: too many failures for this IP + email, this email or this IP -> wait (15 minutes window).
  const ip = clientIp(request.headers);
  // Memory first (cheap), then the shared count in the database (holds across server instances).
  if (!loginLimiter.allowed(ip, email)) return go(`${back}?error=too_many`);
  if ((await throttleAllowed("login", ip, email)) === false) return go(`${back}?error=too_many`);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    loginLimiter.fail(ip, email);
    await throttleFail("login", ip, email);
    return go(`${back}?error=invalid`);
  }
  loginLimiter.succeed(ip, email);
  await throttleSucceed("login", ip, email);
  // Fix 6: an invitation is accepted only on the inviting school's own domain (signing in there is the yes).
  await supabase.rpc("accept_my_invitations", { p_school: tenant.kind === "school" ? tenant.schoolId : null });
  // R20: audit the sign-in for this domain's school (refused, and so not written, for non-members;
  // /dashboard then signs them out). On the admin host: platform login, super admin only.
  if (tenant.kind === "school" || tenant.kind === "admin") {
    await supabase.rpc("log_login", { p_school: tenant.kind === "school" ? tenant.schoolId : null });
  }
  return go(home);
}
