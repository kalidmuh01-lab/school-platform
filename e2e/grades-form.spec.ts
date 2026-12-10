import { expect, test } from "@playwright/test";
import { at, login } from "./helpers/auth";

// The new-assessment form: terms read "Term 1", "Term 2"…, and on a phone the date field has room.
test("new assessment form: term names and a full-width date on phones", async ({ page }, info) => {
  await login(page, "alpha.localhost", "teacher.multi");
  const href = await page.getByRole("region", { name: "My classes" }).getByRole("listitem").filter({ hasText: "Grade 4" }).getByRole("link").first().getAttribute("href");
  await page.goto(at("alpha.localhost", `${href}/grades`));
  await expect(page).toHaveURL(/\/grades$/);
  const term = page.getByRole("combobox", { name: "Term" }).first();
  const options = await term.locator("option").allTextContents();
  expect(options.length).toBeGreaterThan(0);
  for (const o of options) expect(o).toMatch(/^Term \d+$/);
  const date = page.getByLabel("Date");
  const box = await date.boundingBox();
  if (info.project.name === "phone") expect(box?.width ?? 0).toBeGreaterThan(260);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("the New assessment jump link shows only when the list is long", async ({ page }) => {
  await login(page, "alpha.localhost", "teacher.multi");
  const href = await page.getByRole("region", { name: "My classes" }).getByRole("listitem").filter({ hasText: "Grade 4" }).getByRole("link").first().getAttribute("href");
  await page.goto(at("alpha.localhost", `${href}/grades`));
  const items = await page.getByRole("region", { name: "Assessments" }).getByRole("listitem").count();
  const jump = page.locator('main a[href="#new-assessment"]');
  await expect(jump).toHaveCount(items >= 3 ? 1 : 0);
  await expect(page.getByRole("heading", { name: "New assessment" })).toBeVisible();
});
