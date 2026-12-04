import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getTenant } from "@/lib/tenant-server";

const REASONS = new Set(["no_membership", "school_suspended", "signed_out"]);

async function signOut(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  const reason = request.nextUrl.searchParams.get("reason") ?? "signed_out";
  // Relative redirect: stay on the school's own domain (request.url can carry the server's origin).
  // The platform domain has no school login: affiliates go back to the member page.
  const target = (await getTenant()).kind === "root"
    ? "/member"
    : `/login?error=${REASONS.has(reason) ? reason : "signed_out"}`;
  return new NextResponse(null, { status: 303, headers: { location: target } });
}

/**
 * R22: GET is used by our own redirects (/logout?reason=...). A GET started by another site
 * (an image or link elsewhere) must not sign anyone out. Browsers say where a request comes from
 * in Sec-Fetch-Site; without that header (old browsers) the request is allowed as before.
 */
export async function GET(request: NextRequest) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return new NextResponse(null, { status: 303, headers: { location: "/dashboard" } });
  }
  return signOut(request);
}
export const POST = signOut;
