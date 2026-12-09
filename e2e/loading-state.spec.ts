import { expect, test } from "@playwright/test";
import { login } from "./helpers/auth";

// On a slow connection a tap in the menu must change the screen at once: a bar shows at the top
// (with a "Loading…" status for screen readers) until the next page arrives.
test("a menu tap shows the loading view until the page arrives", async ({ page }) => {
  await login(page, "alpha.localhost", "teacher.multi");
  await expect(page).toHaveURL(/\/dashboard$/);

  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route("**/students**", async (route) => {
    if (route.request().headers()["rsc"]) await gate;
    await route.fallback();
  });

  const nav = page.getByRole("navigation", { name: "Main menu" });
  await nav.getByRole("link", { name: "Students" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Loading…" })).toBeAttached();
  await expect(page.getByTestId("nav-progress")).toBeVisible();

  release();
  await expect(page.getByRole("heading", { level: 1, name: "Students" })).toBeVisible();
  await expect(page.getByTestId("nav-progress")).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Loading…" })).toHaveCount(0);
});
