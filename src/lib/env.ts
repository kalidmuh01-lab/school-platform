export function supabasePublicEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) throw new Error("NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set");
  return { url, anonKey };
}

/** Platform root domain. Not decided yet, so it always comes from PLATFORM_ROOT_DOMAIN. */
export function rootDomain(): string {
  return (process.env.PLATFORM_ROOT_DOMAIN || "localhost").trim().toLowerCase();
}

/**
 * Optional extra super admin host (e.g. a demo tunnel that cannot be admin.<root>). Off when unset.
 * Must be the real public host: the login form checks Origin against it, so rewriting Host does not work.
 */
export function adminHost(): string {
  return (process.env.PLATFORM_ADMIN_HOST || "").trim().toLowerCase();
}
