/**
 * Security headers for every response (R18, REVIEW.md review 7).
 * - Framing is forbidden twice (CSP frame-ancestors + X-Frame-Options), so no other site can
 *   hide the app in a frame and trick an admin into clicking "Suspend school".
 * - Scripts, styles, images and forms stay on our own origin. Next.js needs inline scripts for
 *   hydration and React sets some inline styles, so 'unsafe-inline' stays for those two; a nonce
 *   based policy can replace it later. 'unsafe-eval' is only for the dev server.
 */
export type Header = { key: string; value: string };

export function securityHeaders(dev: boolean): Header[] {
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${dev ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
  return [
    { key: "Content-Security-Policy", value: csp },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
    // Browsers ignore HSTS over plain http (local dev), so it is safe to send always.
    { key: "Strict-Transport-Security", value: "max-age=31536000" },
  ];
}
