import { expect, test } from "@playwright/test";
import { at, login } from "./helpers/auth";

// A class is always shown with its grade level ("Grade 4 East"), never as the stream alone ("East").
// Seed: teacher.multi edits Grade 4 East and Grade 5 East; parent.many has children in this year's classes.
test("a teacher sees full class names on home and on the attendance page", async ({ page }) => {
  await login(page, "alpha.localhost", "teacher.multi");
  const panel = page.getByRole("region", { name: "My classes" });
  await expect(panel.getByRole("link", { name: "Grade 4 East", exact: true })).toBeVisible();
  await expect(panel.getByRole("link", { name: "Grade 5 East", exact: true })).toBeVisible();
  await panel.getByRole("listitem").filter({ hasText: "Grade 4 East" }).getByRole("link", { name: "Take attendance" }).click();
  await expect(page).toHaveURL(/\/attendance/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Grade 4 East");
});

test("a parent sees each child's class on home and on the child's page", async ({ page }) => {
  await login(page, "alpha.localhost", "parent.many");
  await page.goto(at("alpha.localhost", "/dashboard"));
  const classes = page.getByTestId("child-class");
  expect(await classes.count()).toBeGreaterThan(0);
  for (const text of await classes.allTextContents()) expect(text).toMatch(/^Grade \d+ \S+ · /);
  await page.getByRole("region", { name: "My children" }).getByRole("listitem").first().getByRole("link").click();
  await expect(page).toHaveURL(/\/students\/[0-9a-f-]{36}$/);
  await expect(page.locator("main header p, main p").first()).toContainText(/Grade \d+ \S+ · /);
});

test("class links on the teacher's home are easy to tap (44 px)", async ({ page }) => {
  await login(page, "alpha.localhost", "teacher.multi");
  const link = page.getByRole("region", { name: "My classes" }).getByRole("link", { name: "Grade 4 East", exact: true });
  expect((await link.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
});
