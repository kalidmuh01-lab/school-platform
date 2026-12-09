import { expect, test, type Locator } from "@playwright/test";
import { at, login } from "./helpers/auth";

// Small text links a teacher uses all day must still be easy to hit with a thumb: 44 px tall at least.
async function tall(link: Locator) {
  const box = await link.boundingBox();
  expect(box, "link is on screen").not.toBeNull();
  expect(box!.height).toBeGreaterThanOrEqual(44);
}

test("back links, See all and the sign-in page links are 44 px tall", async ({ page }) => {
  await page.goto(at("alpha.localhost", "/login"));
  await tall(page.getByRole("link", { name: "Forgot password?" }));
  await tall(page.getByRole("link", { name: "Privacy policy" }));

  await login(page, "alpha.localhost", "teacher.multi");
  await expect(page).toHaveURL(/\/dashboard$/);
  await tall(page.getByRole("link", { name: "See all" }).first());

  await page.goto(at("alpha.localhost", "/classes"));
  await page.getByRole("link", { name: "Grade 4 East" }).click();
  const back = page.getByRole("main").getByRole("link", { name: "Classes", exact: true });
  await tall(back);
  await page.getByRole("link", { name: "Grades" }).first().click();
  await tall(page.getByRole("main").getByRole("link", { name: "Back", exact: true }));
});
