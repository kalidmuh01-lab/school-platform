import { NextResponse, type NextRequest } from "next/server";
import { rootDomain } from "@/lib/env";
import { LAST_SCHOOL_COOKIE, LAST_SCHOOL_MAX_AGE, parseSchoolSlug, requestOrigin, schoolLoginUrl } from "@/lib/find-school";
import { classifyHost, requestHost } from "@/lib/host";

/**
 * "Find your school" on the platform domain: a plain form POST that sends the browser to
 * `{slug}.{PLATFORM_ROOT_DOMAIN}/login`. No database lookup (the answer is the same for a school
 * that exists and one that does not, so nobody can probe which schools use the platform). The
 * target is built from the server's root domain only, never from the Host header or the form.
 */
const back = (path: string) => new NextResponse(null, { status: 303, headers: { location: path } });

export async function POST(request: NextRequest) {
  const host = requestHost(request.headers);
  if (!host || classifyHost(host, rootDomain()) !== "root") return new NextResponse(null, { status: 404 });

  // Posted from another site: do nothing (it could otherwise plant a "used on this device" school).
  const origin = request.headers.get("origin");
  let originHost = "";
  try { originHost = origin ? new URL(origin).hostname : ""; } catch { originHost = ""; }
  if (!originHost || originHost !== host) return back("/login");

  const form = await request.formData().catch(() => null);
  const slug = parseSchoolSlug(form?.get("school"));
  if (!slug) return back("/login?error=address");

  const from = requestOrigin(request.headers);
  const response = back(schoolLoginUrl(slug, rootDomain(), from));
  // Remembered on the platform host only (no Domain attribute), read only by /login.
  response.cookies.set(LAST_SCHOOL_COOKIE, slug, {
    path: "/login",
    maxAge: LAST_SCHOOL_MAX_AGE,
    sameSite: "lax",
    secure: from.proto === "https:",
    httpOnly: true,
  });
  return response;
}
