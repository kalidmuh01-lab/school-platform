import { expect, test } from "@playwright/test";
import { at, login } from "./helpers/auth";

// What a parent sees: their tab and page say "My children", and a child's report cards are listed
// newest first, all in the same style, each with its status.
test("a parent's menu and list say My children; report cards newest first", async ({ page }) => {
  await login(page, "alpha.localhost", "parent.many");
  const nav = page.getByRole("navigation", { name: "Main menu" });
  await expect(nav.getByRole("link", { name: "My children" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Students" })).toHaveCount(0);
  await nav.getByRole("link", { name: "My children" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("My children");

  await page.goto(at("alpha.localhost", "/students?q=A0001"));
  await page.getByRole("link", { name: /A0001/ }).click();
  await expect(page).toHaveURL(/\/students\/[0-9a-f-]{36}$/);
  const cards = page.getByRole("region", { name: "Report cards" }).getByRole("link");
  await expect(cards.first()).toBeVisible();
  const names = await cards.allTextContents();
  expect(names.length).toBeGreaterThan(1);
  const years = names.map((n) => n.slice(0, 4));
  expect([...years].sort().reverse()).toEqual(years);
  const classes = await cards.evaluateAll((as) => as.map((a) => a.className));
  expect(new Set(classes).size).toBe(1);

  // UI-REVIEW-2 item 6: a back link to the parent's own list.
  await page.locator("main").getByRole("link", { name: "My children" }).click();
  await expect(page).toHaveURL(/\/students$/);
});

test("a teacher's menu still says Students", async ({ page }) => {
  await login(page, "alpha.localhost", "teacher.multi");
  await expect(page.getByRole("navigation", { name: "Main menu" }).getByRole("link", { name: "Students" })).toBeVisible();

  // UI-REVIEW-2 item 6: the student page links back to Students.
  await page.goto(at("alpha.localhost", "/students?q=A0001"));
  await page.getByRole("link", { name: /A0001/ }).click();
  await expect(page).toHaveURL(/\/students\/[0-9a-f-]{36}$/);
  await page.locator("main").getByRole("link", { name: "Students" }).click();
  await expect(page).toHaveURL(/\/students$/);
});
