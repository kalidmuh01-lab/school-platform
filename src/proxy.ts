import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { rootDomain, supabasePublicEnv } from "@/lib/env";
import { classifyHost, normalizeHost } from "@/lib/host";
import { encodeTenant, TENANT_HEADER, type Tenant } from "@/lib/tenant";

async function resolveTenant(host: string, url: string, anonKey: string): Promise<Tenant> {
  const kind = classifyHost(host, rootDomain());
  if (kind !== "school") return { kind };
  if (!host) return { kind: "unknown" };
  const res = await fetch(`${url}/rest/v1/rpc/school_for_host`, {
    method: "POST",
    headers: { apikey: anonKey, authorization: `Bearer ${anonKey}`, "content-type": "application/json" },
    body: JSON.stringify({ p_host: host }),
    cache: "no-store",
  });
  if (!res.ok) return { kind: "unknown" };
  const rows = (await res.json()) as Array<{
    school_id: string; slug: string; name: string; logo_path: string | null; default_locale: string; status: string;
  }>;
  const s = rows[0];
  if (!s) return { kind: "unknown" };
  return {
    kind: "school",
    schoolId: s.school_id,
    slug: s.slug,
    name: s.name,
    logoPath: s.logo_path,
    locale: s.default_locale === "sw" ? "sw" : "en",
    status: s.status,
  };
}

export async function proxy(request: NextRequest) {
  const { url, anonKey } = supabasePublicEnv();
  const tenant = await resolveTenant(normalizeHost(request.headers.get("host")), url, anonKey);

  // Never pass on a tenant header sent by the client: always overwrite it.
  const forwardHeaders = () => {
    const h = new Headers(request.headers);
    h.set(TENANT_HEADER, encodeTenant(tenant));
    return h;
  };

  let response = NextResponse.next({ request: { headers: forwardHeaders() } });
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request: { headers: forwardHeaders() } });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  // Refreshes an expired session and validates the JWT.
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
