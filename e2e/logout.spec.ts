import { expect, test } from "@playwright/test";
import { at, login } from "./helpers/auth";

// R22: another website cannot sign a user out with a link or an image (cross-site GET).
test("a cross-site GET to /logout does not sign the user out", async ({ page }) => {
  await login(page, "alpha.localhost", "teacher.multi");
  await expect(page).toHaveURL(/\/dashboard$/);
  const res = await page.request.get(at("alpha.localhost", "/logout"), {
    headers: { "sec-fetch-site": "cross-site" },
    maxRedirects: 0,
  });
  expect(res.status()).toBe(303);
  expect(res.headers()["location"]).toBe("/dashboard");
  await page.goto(at("alpha.localhost", "/dashboard"));
  await expect(page).toHaveURL(/\/dashboard$/);

  // The Sign out button (same site, POST) still works.
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login\?error=signed_out/);
});
