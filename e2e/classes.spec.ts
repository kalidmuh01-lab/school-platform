import { expect, test } from "@playwright/test";
import { at, login, loginAdminWithNewMfa } from "./helpers/auth";

// R3: the class page is paged on the server and "Add student" is a server search (?sq=).
test.describe("class page", () => {
  test("a teacher sees the class list and count but no student search", async ({ page }) => {
    await login(page, "bravo.localhost", "teacher.bravo");
    await page.goto(at("bravo.localhost", "/classes"));
    await page.getByRole("link", { name: /Blue/ }).click();
    await expect(page.locator("#students")).toContainText("(12)");
    await expect(page.locator("#students + ul > li")).toHaveCount(12);
    await expect(page.getByRole("search")).toHaveCount(0);
  });

  test.describe("admin", () => {
    test.describe.configure({ retries: 0 });
    test("an admin finds a student by server search and adds them; enrolled ones are not offered", async ({ page }, info) => {
      test.skip(info.project.name !== "desktop", "state-changing test runs once");
      await loginAdminWithNewMfa(page, "bravo.localhost", "admin.bravo");
      await page.goto(at("bravo.localhost", "/classes"));
      await page.getByRole("link", { name: /Blue/ }).click();
      const classUrl = at("bravo.localhost", new URL(page.url()).pathname);
      await expect(page.locator("#students")).toContainText("(12)");
      await expect(page.getByText("Search to find a student to add.")).toBeVisible();

      // Everyone in Bravo is already in Blue: a search finds nobody to add.
      await page.getByPlaceholder("Search student by name or admission number").fill("B001");
      await page.getByRole("button", { name: "Search", exact: true }).click();
      await expect(page).toHaveURL(/sq=B001/);
      await expect(page.getByText("No matching students who can be added.")).toBeVisible();

      // Filter syntax in the search is harmless.
      await page.goto(`${classUrl}?sq=${encodeURIComponent("a,school_id.neq.x")}`);
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Blue");

      // A new student shows up in the search and can be added.
      await page.goto(at("bravo.localhost", "/students/new"));
      await page.getByLabel("Admission number").fill("B900");
      await page.getByLabel("First name").fill("Zed");
      await page.getByLabel("Last name").fill("Newpupil");
      await page.getByRole("button", { name: "Save" }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Zed Newpupil");
      await page.goto(`${classUrl}?sq=Newpupil`);
      await expect(page.getByLabel("Add a student")).toContainText("Newpupil, Zed (B900)");
      await page.getByRole("button", { name: "Add to class" }).click();
      await expect(page.locator("#students")).toContainText("(13)");
      await expect(page.getByRole("link", { name: "Newpupil, Zed" })).toBeVisible();
      // Once enrolled, the same search offers nobody.
      await page.goto(`${classUrl}?sq=Newpupil`);
      await expect(page.getByText("No matching students who can be added.")).toBeVisible();
    });
  });
});
