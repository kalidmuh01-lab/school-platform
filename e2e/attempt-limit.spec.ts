import { expect, test } from "@playwright/test";
import { at } from "./helpers/auth";

// R19: after 5 failed sign-ins for the same email from the same address, the 6th is refused
// with a clear message, even before the password is checked. Uses an email that does not exist,
// so no seeded account is locked for other tests. Desktop only, to keep the failure count low.
test("too many failed sign-ins are refused", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "counts failures; runs once");
  const email = `nobody.${Date.now()}@example.test`;
  for (let i = 0; i < 5; i++) {
    await page.goto(at("alpha.localhost", "/login"));
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("Wrong-password-123");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.locator("main").getByRole("alert")).toContainText("Wrong email or password");
  }
  await page.goto(at("alpha.localhost", "/login"));
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("Wrong-password-123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("Too many failed attempts");
});
