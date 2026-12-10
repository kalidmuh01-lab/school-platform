import { expect, test } from "@playwright/test";
import { at, login } from "./helpers/auth";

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

test("phone menu labels are 13 px and every tab fits on one line, in Somali too", async ({ page, context }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await context.addCookies([{ name: "darilmi_lang", value: "so", url: at("alpha.localhost") }]);
  await login(page, "alpha.localhost", "teacher.multi");
  const nav = page.locator("nav.app-rail");
  const sizes = await nav.locator("a, button").evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent)
    .map((e) => [getComputedStyle(e).fontSize, e.getBoundingClientRect().height] as const));
  expect(sizes.length).toBeGreaterThan(1);
  for (const [size, h] of sizes) { expect(size).toBe("13px"); expect(h).toBeLessThan(64); }
  expect(await nav.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
});
