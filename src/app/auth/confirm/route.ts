import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const TYPES: EmailOtpType[] = ["invite", "recovery", "email"];

// Relative redirects keep the user on the school's own domain.
const go = (path: string) => new NextResponse(null, { status: 303, headers: { location: path } });

/** Link from an invitation or password-reset email. */
export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type") as EmailOtpType | null;
  if (!tokenHash || !type || !TYPES.includes(type)) return go("/login?error=invalid");
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) return go("/login?error=invalid");
  return go(type === "email" ? "/dashboard" : "/set-password");
}
