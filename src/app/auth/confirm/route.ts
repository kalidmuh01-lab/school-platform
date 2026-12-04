import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { requestHost } from "@/lib/host";
import { createClient } from "@/lib/supabase/server";
import { getTenant } from "@/lib/tenant-server";

const TYPES: EmailOtpType[] = ["invite", "recovery", "email"];
const TOKEN = /^[A-Za-z0-9_-]{10,200}$/;

// Relative redirects keep the user on the school's own domain.
const go = (path: string) => new NextResponse(null, { status: 303, headers: { location: path } });

/**
 * Link from an invitation or password-reset email (R21). A GET only shows the "Continue" page:
 * email security scanners open links before the person does, and must not use up the one-time token.
 */
export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash") ?? "";
  const type = request.nextUrl.searchParams.get("type") ?? "";
  if (!TOKEN.test(tokenHash) || !TYPES.includes(type as EmailOtpType)) return go("/login?error=invalid");
  return go(`/auth/continue?${new URLSearchParams({ token_hash: tokenHash, type })}`);
}

/** The person pressed "Continue": verify the token now. Same-host forms only (login CSRF). */
export async function POST(request: NextRequest) {
  // On the platform domain the only invitations are for affiliates: their page is /member.
  const root = (await getTenant()).kind === "root";
  const fail = root ? "/member?error=invalid" : "/login?error=invalid";
  const origin = request.headers.get("origin");
  let originHost = "";
  try { originHost = origin ? new URL(origin).hostname : ""; } catch { originHost = ""; }
  if (!originHost || originHost !== requestHost(request.headers)) return go(fail);

  const form = await request.formData().catch(() => null);
  const tokenHash = String(form?.get("token_hash") ?? "");
  const type = String(form?.get("type") ?? "") as EmailOtpType;
  if (!TOKEN.test(tokenHash) || !TYPES.includes(type)) return go(fail);
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) return go(fail);
  return go(type === "email" ? (root ? "/member" : "/dashboard") : "/set-password");
}
