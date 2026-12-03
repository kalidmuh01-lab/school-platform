/**
 * R19: limits on failed sign-in and MFA attempts, kept in the server's memory.
 *
 * Why: every sign-in reaches Supabase from this server's IP, so Supabase's own per-IP limit is
 * shared by all users and gives no per-account protection. This limiter counts failures per
 * (client IP + email), per email across all IPs, and per client IP across all emails.
 *
 * Limits of this approach (written in REVIEW.md): counts live per server instance and reset on
 * restart; on several instances an attacker gets the limit once per instance. Production also
 * needs a rate-limit rule at the host (see the production checklist).
 */
export type Limits = { perKey: number; perIp: number; perEmail: number; windowMs: number; maxEntries?: number };

export class AttemptLimiter {
  private hits = new Map<string, number[]>();
  constructor(private readonly limits: Limits) {}

  private recent(key: string, now: number): number[] {
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < this.limits.windowMs);
    if (list.length) this.hits.set(key, list); else this.hits.delete(key);
    return list;
  }

  allowed(ip: string, email: string, now = Date.now()): boolean {
    return this.recent(`k:${ip}|${email}`, now).length < this.limits.perKey
      && this.recent(`e:${email}`, now).length < this.limits.perEmail
      && this.recent(`i:${ip}`, now).length < this.limits.perIp;
  }

  fail(ip: string, email: string, now = Date.now()): void {
    for (const key of [`k:${ip}|${email}`, `e:${email}`, `i:${ip}`]) {
      const list = this.recent(key, now);
      list.push(now);
      this.hits.set(key, list);
    }
    this.trim();
  }

  succeed(ip: string, email: string): void {
    this.hits.delete(`k:${ip}|${email}`);
  }

  size(): number {
    return this.hits.size;
  }

  /** Drops the oldest keys when the map grows past maxEntries (a Map keeps insertion order). */
  private trim(): void {
    const max = (this.limits.maxEntries ?? 50_000) * 3;
    while (this.hits.size > max) {
      const first = this.hits.keys().next().value;
      if (first === undefined) break;
      this.hits.delete(first);
    }
  }
}

const IP = /^[0-9a-fA-F:.]{2,45}$/;

/** Client IP as set by the hosting proxy (first x-forwarded-for entry), else x-real-ip. */
export function clientIp(h: { get(name: string): string | null }): string {
  const first = (h.get("x-forwarded-for") ?? "").split(",")[0]?.trim() ?? "";
  if (IP.test(first)) return first;
  const real = (h.get("x-real-ip") ?? "").trim();
  return IP.test(real) ? real : "unknown";
}

const WINDOW = 15 * 60_000;
/** Shared limiters for this server process. */
export const loginLimiter = new AttemptLimiter({ perKey: 5, perEmail: 20, perIp: 30, windowMs: WINDOW });
export const mfaLimiter = new AttemptLimiter({ perKey: 5, perEmail: 10, perIp: 30, windowMs: WINDOW });
