import { adminHost, rootDomain, supabasePublicEnv } from "@/lib/env";
import { classifyHost } from "@/lib/host";
import type { Tenant } from "@/lib/tenant";

type Row = { school_id: string; slug: string; name: string; logo_path: string | null; default_locale: string; status: string };

/** Host -> school, for routing and branding only. Never proof of access. */
export async function resolveTenant(host: string): Promise<Tenant> {
  if (!host) return { kind: "unknown" };
  const kind = classifyHost(host, rootDomain(), adminHost());
  if (kind !== "school") return { kind };
  const { url, anonKey } = supabasePublicEnv();
  const res = await fetch(`${url}/rest/v1/rpc/school_for_host`, {
    method: "POST",
    headers: { apikey: anonKey, authorization: `Bearer ${anonKey}`, "content-type": "application/json" },
    body: JSON.stringify({ p_host: host }),
    cache: "no-store",
  });
  if (!res.ok) return { kind: "unknown" };
  const s = ((await res.json()) as Row[])[0];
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
