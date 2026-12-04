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
