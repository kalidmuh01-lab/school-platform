import { expect, test } from "@playwright/test";
import { at } from "./helpers/auth";

// R18: every page carries the security headers, and the app refuses to be framed.
test("security headers on the sign-in page", async ({ request }) => {
  const res = await request.get(at("alpha.localhost", "/login"));
  const h = res.headers();
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
});

test("another site cannot show the app in a frame", async ({ page }) => {
  await page.setContent(`<iframe id="f" src="${at("alpha.localhost", "/login")}"></iframe>`);
  await page.waitForTimeout(1500);
  const frame = page.frame({ url: /\/login/ });
  // Blocked frames never load our page: no frame with our content, or an empty one.
  const text = frame ? await frame.locator("body").innerText().catch(() => "") : "";
  expect(text).not.toContain("Sign in");
});
