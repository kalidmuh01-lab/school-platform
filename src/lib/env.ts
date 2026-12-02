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
