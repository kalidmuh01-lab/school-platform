import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { at, login } from "./helpers/auth";

// Date fields read day, month, year ("09 Dec 2026") in our own words, whatever the browser
// language, and still send ISO yyyy-mm-dd under the same name.
const DMY_EN = /^\d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}$/;

async function gradesPage(page: import("@playwright/test").Page) {
  await login(page, "alpha.localhost", "teacher.multi");
  const href = await page.getByRole("region", { name: "My classes" }).getByRole("listitem").filter({ hasText: "Grade 4" }).getByRole("link").first().getAttribute("href");
  return href!;
}

test("new assessment date reads day month year, sends ISO and is easy to tap", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const href = await gradesPage(page);
  await page.goto(at("alpha.localhost", `${href}/grades`));
  const shown = page.getByTestId("date-date");
  const input = page.getByLabel("Date");
  await expect(shown).toHaveText(DMY_EN);
  await expect(input).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);

  await input.fill("2026-12-09");
  await expect(shown).toHaveText("09 Dec 2026");
  await expect(input).toHaveValue("2026-12-09");
  await input.fill("2027-02-01");
  await expect(shown).toHaveText("01 Feb 2027");

  // The whole field is the tap target: at least 44 px high, and the native input covers it.
  const field = await input.boundingBox();
  expect(field?.height ?? 0).toBeGreaterThanOrEqual(44);
  expect(field?.width ?? 0).toBeGreaterThan(260);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).include("#new-assessment").analyze()).violations).toEqual([]);
});

test("attendance day picker sends ISO in the address", async ({ page }) => {
  const href = await gradesPage(page);
  await page.goto(at("alpha.localhost", `${href}/attendance`));
  await page.getByLabel("Date").fill("2026-11-02");
  await expect(page.getByTestId("date-date")).toHaveText("02 Nov 2026");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page).toHaveURL(/[?&]date=2026-11-02/);
  await expect(page.getByTestId("date-date")).toHaveText("02 Nov 2026");
  // A day must stay selected here, so there is no clear button.
  await expect(page.getByRole("button", { name: "Clear date" })).toHaveCount(0);
});

test("a Somali page still shows English month names", async ({ page, context }) => {
  const href = await gradesPage(page);
  await context.addCookies([{ name: "darilmi_lang", value: "so", url: at("alpha.localhost") }]);
  await page.goto(at("alpha.localhost", `${href}/grades`));
  await expect(page.locator("html")).toHaveAttribute("lang", "so");
  const input = page.locator('input[type="date"][name="date"]');
  await input.fill("2026-07-15");
  await expect(page.getByTestId("date-date")).toHaveText("15 Jul 2026");
  await input.fill("2026-12-09");
  await expect(page.getByTestId("date-date")).toHaveText("09 Dec 2026");
  await expect(input).toHaveValue("2026-12-09");
});
