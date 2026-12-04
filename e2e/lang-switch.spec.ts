import { expect, test } from "@playwright/test";
import { at, login } from "./helpers/auth";

// Bravo's default language is Somali; the EN/SO switch overrides it for this person only.
test("the EN/SO switch changes the language on every page and is remembered", async ({ page }) => {
  await login(page, "bravo.localhost", "teacher.bravo");
  await expect(page).toHaveURL(/\/dashboard$/);
  const nav = page.getByRole("navigation", { name: /Liiska guud|Main menu/ });
  await expect(nav.getByRole("link", { name: "Ardayda" })).toBeVisible();

  await page.getByRole("button", { name: "EN" }).filter({ visible: true }).click();
  await expect(nav.getByRole("link", { name: "Students" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  await page.goto(at("bravo.localhost", "/classes"));
  await expect(nav.getByRole("link", { name: "Classes" })).toBeVisible();
  await expect(page.getByRole("button", { name: "EN" }).filter({ visible: true })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "SO" }).filter({ visible: true }).click();
  await expect(nav.getByRole("link", { name: "Fasallada" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "so");
});

test("the login page of a school has the switch too", async ({ page }) => {
  await page.goto(at("bravo.localhost", "/login"));
  await expect(page.getByRole("button", { name: "Soo gal" })).toBeVisible();
  await page.getByRole("button", { name: "EN" }).click();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
});

test("the public website has the switch, in the phone menu and on desktop", async ({ page }, info) => {
  await page.goto(at("localhost", "/"));
  if (info.project.name === "phone") await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("button", { name: "SO" }).filter({ visible: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "so");
  await expect(page.getByRole("link", { name: "Qiimaha" }).first()).toBeAttached();
});

// A grid without columns sizes to its widest unbreakable line (the long school address on a
// tunnel or custom domain) and pushed the login card past the phone screen. Keep it inside.
test("the school login and start page fit the screen width", async ({ page }) => {
  for (const path of ["/login", "/"]) {
    await page.goto(at("bravo.localhost", path));
    await page.evaluate(() => {
      const p = document.querySelector("main p.truncate") ?? document.querySelector("main p");
      if (p) p.textContent = "a-very-long-school-address-that-is-much-wider-than-a-phone.example.com";
    });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});
