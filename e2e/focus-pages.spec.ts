import { expect, test } from "@playwright/test";
import { at, login } from "./helpers/auth";

// While a person must finish one step (a new password, two-step sign-in), the full menu is hidden:
// its links would only lead to pages that refuse. A plain top bar keeps the school name and Sign out.
// (The /mfa page is covered in get-started.spec.ts, which owns that admin's MFA enrollment.)
test("the set-password page shows a top bar with Sign out instead of the menu", async ({ page }) => {
  await login(page, "alpha.localhost", "teacher.multi");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto(at("alpha.localhost", "/set-password"));
  await expect(page.getByRole("navigation", { name: "Main menu" })).toHaveCount(0);
  await expect(page.getByRole("banner")).toContainText("Alpha Academy");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeInViewport();
  // Review 2026-12-09, finding 4: after a password sign-in (not an email link) no password can be set.
  await expect(page.getByText("This link is no longer valid.", { exact: false })).toBeVisible();
  await expect(page.getByLabel(/^New password/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Get a new link" })).toHaveAttribute("href", "/login/forgot");

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login\?error=signed_out/);
});
