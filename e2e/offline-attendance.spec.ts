import { expect, test } from "@playwright/test";
import { at, login } from "./helpers/auth";

// Bravo is a Somali school, so the UI text below is Somali.
// Offline attendance: a save without signal stays on the phone and is sent when the signal returns.
test("attendance saved without signal is kept on the phone and sent when the signal returns", async ({ page, context }, info) => {
  // A past Sunday inside Bravo's 2026 school year but between terms (the database refuses days
  // outside the year), one per project, so the runs do not touch each other or other tests.
  const day = info.project.name === "phone" ? "2026-04-12" : "2026-04-19";
  await login(page, "bravo.localhost", "teacher.bravo");
  await page.goto(at("bravo.localhost", "/classes"));
  await page.getByRole("link", { name: /Blue/ }).click();
  const href = await page.locator('a[href$="/attendance"]').first().getAttribute("href");
  await page.goto(at("bravo.localhost", `${href}?date=${day}`));

  const first = page.locator("#attendance-form fieldset").first();
  await context.setOffline(true);
  await first.getByText("Maqan", { exact: true }).click();
  await page.getByRole("button", { name: "Kaydi xaadiriska" }).click();
  await expect(page.getByText(/Ma jiro shabakad/)).toBeVisible();

  await context.setOffline(false);
  await expect(page.getByText(/waa la diray/)).toBeVisible();

  await page.reload();
  await expect(first.locator('input[value="absent"]')).toBeChecked();
  await expect(page.getByText(/Ma jiro shabakad/)).toHaveCount(0);
});

test("an online save still works and shows Saved", async ({ page }, info) => {
  const day = info.project.name === "phone" ? "2026-04-26" : "2026-04-05";
  await login(page, "bravo.localhost", "teacher.bravo");
  await page.goto(at("bravo.localhost", "/classes"));
  await page.getByRole("link", { name: /Blue/ }).click();
  const href = await page.locator('a[href$="/attendance"]').first().getAttribute("href");
  await page.goto(at("bravo.localhost", `${href}?date=${day}`));
  const first = page.locator("#attendance-form fieldset").first();
  await first.getByText("Soo daahay", { exact: true }).click();
  await page.getByRole("button", { name: "Kaydi xaadiriska" }).click();
  await expect(page).toHaveURL(/saved=1/);
  await expect(page.getByText("Waa la kaydiyay.")).toBeVisible();
  await expect(first.locator('input[value="late"]')).toBeChecked();
});
