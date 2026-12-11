import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { at, login } from "./helpers/auth";

// Step 3.5: teachers and parents see class timetables, read only.
// Seed (Alpha, 2026 term 1): G4 East has Mathematics (P1) and English (P2) on Monday in R1;
// G4 West has English on Monday P1 and Kiswahili on Tuesday P1, both in R2.
// parent.many's children A0001 and A0002 are in G4 East. teacher.viewonly has view access to G4 West.

async function showTerm(page: Page, term: string) {
  await page.getByRole("combobox", { name: /^(Term|Xilli-dugsiyeed)$/ }).selectOption({ label: term });
  await page.getByRole("button", { name: /^Show$|^Muuji$/ }).click();
  await expect(page).toHaveURL(/\?term=[0-9a-f-]{36}/);
}

/** Read only: no add form, no remove buttons, and no teacher names (only admins see those). */
async function expectReadOnly(page: Page) {
  await expect(page.locator("#add-lesson")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Remove|Ka saar/ })).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("Teacher");
}

test.describe("timetable, read only", () => {
  test("a parent opens their child's class timetable from the child's page", async ({ page }, info) => {
    await login(page, "alpha.localhost", "parent.many");
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto(at("alpha.localhost", "/students"));
    await page.getByRole("link", { name: /Achieng|Baraka|Chebet/ }).first().click();
    await page.getByRole("link", { name: /^Timetable/ }).click();
    await expect(page).toHaveURL(/\/classes\/[0-9a-f-]{36}\/timetable$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Grade 4 East");
    await showTerm(page, "Term 1");
    await expectReadOnly(page);
    if (info.project.name === "desktop") {
      const row = page.getByRole("table", { name: "Timetable" }).getByRole("row", { name: /P1/ });
      await expect(row.getByRole("cell").nth(0)).toContainText("Mathematics");
      await expect(row.getByRole("cell").nth(0)).toContainText("R1");
    } else {
      const monday = page.getByRole("region", { name: "Monday" });
      await expect(monday).toContainText("Mathematics");
      await expect(monday).toContainText("08:00–08:40");
      await expect(page.getByRole("region", { name: "Tuesday" })).toContainText("No lessons");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    // Back goes to the parent's children, not to the class page.
    await page.locator("main").getByRole("link", { name: "My children" }).click();
    await expect(page).toHaveURL(/\/students$/);
  });

  test("a view-only teacher sees the class timetable; a parent without a child there gets not found", async ({ page }) => {
    await login(page, "alpha.localhost", "teacher.viewonly");
    await page.goto(at("alpha.localhost", "/classes"));
    await page.getByRole("link", { name: /Grade 4 West/ }).click();
    await page.getByRole("link", { name: /^Timetable/ }).click();
    await expect(page).toHaveURL(/\/classes\/[0-9a-f-]{36}\/timetable$/);
    const westUrl = new URL(page.url()).pathname;
    await showTerm(page, "Term 1");
    await expectReadOnly(page);
    await expect(page.locator("main")).toContainText("Kiswahili");
    await expect(page.locator("main")).toContainText("R2");

    // parent.many has no child in G4 West: not found, and none of its lessons.
    await page.context().clearCookies();
    await login(page, "alpha.localhost", "parent.many");
    await expect(page).toHaveURL(/\/dashboard$/);
    const res = await page.goto(at("alpha.localhost", westUrl));
    expect(res?.status()).toBe(404);
    await expect(page.getByText("Kiswahili")).toHaveCount(0);

    // A parent with no children and a teacher without classes: not found either.
    for (const user of ["parent.nochild", "teacher.noclass"]) {
      await page.context().clearCookies();
      await login(page, "alpha.localhost", user);
      await expect(page).toHaveURL(/\/dashboard$/);
      const r = await page.goto(at("alpha.localhost", westUrl));
      expect(r?.status(), user).toBe(404);
    }

    // Another school's teacher on their own domain: not found.
    await page.context().clearCookies();
    await login(page, "bravo.localhost", "teacher.bravo");
    const other = await page.goto(at("bravo.localhost", westUrl));
    expect(other?.status()).toBe(404);
  });

  test("a teacher reaches the timetable from their class page", async ({ page }) => {
    await login(page, "alpha.localhost", "teacher.multi");
    await page.goto(at("alpha.localhost", "/classes"));
    await page.getByRole("link", { name: /Grade 4 East/ }).first().click();
    await page.getByRole("link", { name: /^Timetable/ }).click();
    await showTerm(page, "Term 1");
    await expectReadOnly(page);
    await expect(page.locator("main")).toContainText("Mathematics");
  });

  test("Somali: a parent in Bravo sees the timetable page in Somali", async ({ page }) => {
    await login(page, "bravo.localhost", "parent.bravo");
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto(at("bravo.localhost", "/students"));
    await page.getByRole("link", { name: /Ali|Hassan|Salim/ }).first().click();
    await page.getByRole("link", { name: /^Jadwalka/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Grade 2 Blue");
    await expect(page.locator("main")).toContainText("Jadwalka");
    await expect(page.locator("main")).toContainText("Xilli-dugsiyeedkan weli casharro kuma jiraan.");
    await expectReadOnly(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
});
