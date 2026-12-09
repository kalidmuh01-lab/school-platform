import { expect, test } from "@playwright/test";
import { at } from "./helpers/auth";

const scriptSrc = (csp: string) => csp.split(";").map((d) => d.trim()).find((d) => d.startsWith("script-src ")) ?? "";
const nonceOf = (csp: string) => /'nonce-([A-Za-z0-9+/=]+)'/.exec(csp)?.[1] ?? "";

// R18: every page carries the security headers, and the app refuses to be framed.
test("security headers on the sign-in page", async ({ request }) => {
  const res = await request.get(at("alpha.localhost", "/login"));
  const h = res.headers();
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
});

// Fix 4: scripts run only with this response's nonce; no 'unsafe-inline' for scripts.
test("scripts need a fresh nonce on every page", async ({ request }) => {
  const first = await request.get(at("alpha.localhost", "/login"));
  const second = await request.get(at("alpha.localhost", "/login"));
  const csp1 = first.headers()["content-security-policy"] ?? "";
  const csp2 = second.headers()["content-security-policy"] ?? "";
  expect(scriptSrc(csp1)).toContain("'strict-dynamic'");
  expect(scriptSrc(csp1)).not.toContain("unsafe-inline");
  expect(nonceOf(csp1)).not.toBe("");
  expect(nonceOf(csp1)).not.toBe(nonceOf(csp2));
  // Every script tag of the page carries the header's nonce, so the page still runs.
  const html = await first.text();
  const tags = html.match(/<script\b[^>]*>/g) ?? [];
  expect(tags.length).toBeGreaterThan(0);
  for (const tag of tags) expect(tag).toContain(`nonce="${nonceOf(csp1)}"`);
});

// The classic XSS shape: HTML with an inline event handler lands in the page. Without
// 'unsafe-inline' the browser refuses to run the handler and reports a CSP violation.
test("an injected inline event handler does not run", async ({ page }) => {
  await page.goto(at("alpha.localhost", "/login"));
  const blocked = await page.evaluate(() => new Promise<boolean>((resolve) => {
    document.addEventListener("securitypolicyviolation", () => resolve(true), { once: true });
    const box = document.createElement("div");
    box.innerHTML = `<img src="data:," onerror="window.__injected = true">`;
    document.body.appendChild(box);
    setTimeout(() => resolve(false), 1500);
  }));
  expect(blocked).toBe(true);
  expect(await page.evaluate(() => (window as unknown as { __injected?: boolean }).__injected)).toBeUndefined();
  await expect(page.getByRole("button", { name: /^Sign in$/ })).toBeVisible();
});

test("only the platform's /login may post on to a school host", async ({ request }) => {
  const root = (await request.get(at("localhost", "/login"))).headers()["content-security-policy"] ?? "";
  const school = (await request.get(at("alpha.localhost", "/login"))).headers()["content-security-policy"] ?? "";
  expect(root).toContain("form-action 'self' *.localhost:*");
  expect(school).toMatch(/form-action 'self'(;|$)/);
});

test("another site cannot show the app in a frame", async ({ page }) => {
  await page.setContent(`<iframe id="f" src="${at("alpha.localhost", "/login")}"></iframe>`);
  await page.waitForTimeout(1500);
  const frame = page.frame({ url: /\/login/ });
  // Blocked frames never load our page: no frame with our content, or an empty one.
  const text = frame ? await frame.locator("body").innerText().catch(() => "") : "";
  expect(text).not.toContain("Sign in");
});
