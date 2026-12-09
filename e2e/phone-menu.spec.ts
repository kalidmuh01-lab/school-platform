import { expect, test } from "@playwright/test";
import { login } from "./helpers/auth";

// A teacher's menu fits the phone bar as it is: no "More" tab, Sign out stays one tap away.
// (The school admin's "More" menu is covered in get-started.spec.ts, which owns that admin's MFA.)
test("a teacher's menu has no More tab and Sign out in the bar", async ({ page }) => {
  await login(page, "alpha.localhost", "teacher.multi");
  await expect(page).toHaveURL(/\/dashboard$/);
  const nav = page.getByRole("navigation", { name: "Main menu" });
  await expect(nav.getByRole("button", { name: "More" })).toBeHidden();
  for (const name of ["Home", "Students", "Classes"]) await expect(nav.getByRole("link", { name })).toBeInViewport();
  await expect(nav.getByRole("button", { name: "Sign out" })).toBeInViewport();
});
