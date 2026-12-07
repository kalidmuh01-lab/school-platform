import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { rootDomain, supabasePublicEnv } from "@/lib/env";
import { normalizeHost, pinForwardedHost } from "@/lib/host";
import { contentSecurityPolicy, createNonce, cspFormTargets } from "@/lib/security-headers";

/**
 * Keeps the Supabase session fresh and sets the page CSP with a new nonce for every request
 * (fix 4). Tenant and access are decided in server code, not here.
 */
export async function proxy(request: NextRequest) {
  pinForwardedHost(request.headers); // R7: never trust a client-sent x-forwarded-host
  const nonce = createNonce();
  const csp = contentSecurityPolicy({
    nonce,
    dev: process.env.NODE_ENV === "development",
    formTargets: cspFormTargets(normalizeHost(request.headers.get("host")), request.nextUrl.pathname, rootDomain()),
  });
  // Next.js reads the nonce from the request's CSP header and puts it on its own script tags.
  request.headers.set("x-nonce", nonce);
  request.headers.set("content-security-policy", csp);

  const { url, anonKey } = supabasePublicEnv();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  await supabase.auth.getClaims();
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
