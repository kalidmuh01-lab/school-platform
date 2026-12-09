import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { at, login } from "./helpers/auth";

// A parent whose account has no children linked yet is told why and who can fix it.
test("a parent with no children linked sees what to do on home", async ({ page }) => {
  await login(page, "alpha.localhost", "parent.nochild");
  await page.goto(at("alpha.localhost", "/dashboard"));
  const panel = page.getByRole("region", { name: "My children" }).or(page.locator("section", { hasText: "My children" })).first();
  await expect(page.getByTestId("no-children")).toHaveText("No children are linked to your account yet. Ask your school to link your child.");
  await expect(panel.getByRole("link", { name: "See all" })).toHaveCount(0);
  await expect(page.getByText("Nothing here yet.")).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("a parent with children still gets the list and See all", async ({ page }) => {
  await login(page, "alpha.localhost", "parent.many");
  await page.goto(at("alpha.localhost", "/dashboard"));
  await expect(page.getByTestId("no-children")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "See all" })).toBeVisible();
});
