import { classifyHost } from "./host";

/**
 * Security headers (R18, REVIEW.md review 7; fix 4 in docs/security-fixes-before-launch.md).
 * - Framing is forbidden twice (CSP frame-ancestors + X-Frame-Options), so no other site can
 *   hide the app in a frame and trick an admin into clicking "Suspend school".
 * - Scripts: only those carrying this request's nonce run, plus what they load ('strict-dynamic').
 *   There is no 'unsafe-inline' for scripts, so HTML injected into a page (an inline <script> or an
 *   onerror="..." handler) does not run. The proxy (src/proxy.ts) makes a new nonce per request and
 *   Next.js puts it on its own script tags. 'unsafe-eval' is only for the dev server.
 * - Styles keep 'unsafe-inline': React sets inline style attributes, and styles cannot run code.
 * - `formTargets` widens form-action for one page only: "Find your school" on the platform domain
 *   posts to itself and is then redirected (303) to the school's own sign-in host, and browsers
 *   check form-action on every redirect of a form submission too.
 */
export type Header = { key: string; value: string };

/** Headers for every response. The page CSP is set per request by the proxy (it needs a nonce). */
export function securityHeaders(): Header[] {
  return [
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
    // Browsers ignore HSTS over plain http (local dev), so it is safe to send always.
    { key: "Strict-Transport-Security", value: "max-age=31536000" },
  ];
}

const NONCE = /^[A-Za-z0-9+/]{16,64}={0,2}$/;

/** Base64 of 16 random bytes, new for every request. */
export function createNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

/** CSP for a page or route response. The nonce must be the one Next.js puts on its scripts. */
export function contentSecurityPolicy(input: { nonce: string; dev: boolean; formTargets?: string[] }): string {
  if (!NONCE.test(input.nonce)) throw new Error("invalid CSP nonce");
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${input.nonce}' 'strict-dynamic'${input.dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${input.dev ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    ["form-action 'self'", ...(input.formTargets ?? [])].join(" "),
    "frame-ancestors 'none'",
  ].join("; ");
}

/** CSP for files the proxy does not see (icons, images): they may run nothing. */
export function staticAssetCsp(): string {
  return "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; frame-ancestors 'none'";
}

/** Only "Find your school" (/login on the platform host) may post on to the school hosts. */
export function cspFormTargets(host: string, pathname: string, rootDomain: string): string[] {
  return pathname === "/login" && classifyHost(host, rootDomain) === "root" ? [schoolHostsSource(rootDomain)] : [];
}

/** CSP source for every school sub-domain of the platform: `*.{root}:*` (any port, for local dev). */
export function schoolHostsSource(rootDomain: string): string {
  return `*.${rootDomain}:*`;
}
