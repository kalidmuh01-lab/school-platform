import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const REASONS = new Set(["no_membership", "school_suspended", "signed_out"]);

async function signOut(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  const reason = request.nextUrl.searchParams.get("reason") ?? "signed_out";
  const target = new URL("/login", request.url);
  target.searchParams.set("error", REASONS.has(reason) ? reason : "signed_out");
  return NextResponse.redirect(target, { status: 303 });
}

export const GET = signOut;
export const POST = signOut;
