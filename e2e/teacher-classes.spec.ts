import { expect, test } from "@playwright/test";
import { at, login } from "./helpers/auth";

// Every member can read the school's class names, but a teacher's home and "My classes" list only
// the classes the admin gave them, in the active year. Seed: teacher.multi edits G4 East and G5 East
// (and G3 East in the archived year); teacher.viewonly may only view G4 West; teacher.noclass has none.
test.describe("a teacher sees only their own classes", () => {
  test("a teacher with classes: this year's own classes, each with Take attendance", async ({ page }) => {
    await login(page, "alpha.localhost", "teacher.multi");
    await expect(page).toHaveURL(/\/dashboard$/);
    const panel = page.getByRole("region", { name: "My classes" });
    const rows = panel.getByRole("listitem");
    await expect(rows).toHaveCount(2);
    await expect(rows.filter({ hasText: "Grade 4" })).toContainText("East");
    await expect(rows.filter({ hasText: "Grade 5" })).toContainText("East");
    await expect(rows.filter({ hasText: "Grade 3" })).toHaveCount(0);
    await expect(panel.getByRole("link", { name: "Take attendance" })).toHaveCount(2);
  });

  test("a teacher with view-only access: the class is shown as view only, nothing to mark", async ({ page }) => {
    await login(page, "alpha.localhost", "teacher.viewonly");
    await expect(page).toHaveURL(/\/dashboard$/);
    const panel = page.getByRole("region", { name: "My classes" });
    await expect(panel.getByRole("listitem")).toHaveCount(1);
    await expect(panel.getByRole("listitem")).toContainText("West");
    await expect(panel.getByText("View only")).toBeVisible();
    await expect(panel.getByRole("link", { name: "Take attendance" })).toHaveCount(0);
    await expect(page.getByText("Classes not marked", { exact: true }).locator("..")).toContainText("0");
  });

  test("a teacher with no classes gets a clear message, on home and on Classes", async ({ page }) => {
    await login(page, "alpha.localhost", "teacher.noclass");
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByTestId("no-own-classes")).toHaveText("You have no classes yet. Your school admin gives you your classes.");
    await expect(page.getByRole("link", { name: "Take attendance" })).toHaveCount(0);
    await page.goto(at("alpha.localhost", "/classes"));
    await expect(page.getByTestId("no-own-classes")).toBeVisible();
    await expect(page.getByRole("link", { name: "Take attendance" })).toHaveCount(0);
  });
});
