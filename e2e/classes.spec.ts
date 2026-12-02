import { expect, test } from "@playwright/test";
import { at, login, loginAdminWithNewMfa } from "./helpers/auth";

// Bravo is a Swahili school, so the UI text below is Swahili.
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
      await expect(page).toHaveURL(/\/classes\/[0-9a-f-]{36}/);
      const classUrl = at("bravo.localhost", new URL(page.url()).pathname);
      await expect(page.locator("#students")).toContainText("(12)");
      await expect(page.getByText("Tafuta ili kupata mwanafunzi wa kuongeza.")).toBeVisible();

      // Everyone in Bravo is already in Blue: a search finds nobody to add.
      await page.getByPlaceholder("Tafuta mwanafunzi kwa jina au namba ya usajili").fill("B001");
      await page.getByRole("button", { name: "Tafuta", exact: true }).click();
      await expect(page).toHaveURL(/sq=B001/);
      await expect(page.getByText("Hakuna mwanafunzi anayeweza kuongezwa.")).toBeVisible();

      // Filter syntax in the search is harmless.
      await page.goto(`${classUrl}?sq=${encodeURIComponent("a,school_id.neq.x")}`);
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Blue");

      // A new student shows up in the search and can be added.
      await page.goto(at("bravo.localhost", "/students/new"));
      await page.getByLabel("Nambari ya usajili").fill("B900");
      await page.getByLabel("Jina la kwanza").fill("Zed");
      await page.getByLabel("Jina la ukoo").fill("Newpupil");
      await page.getByRole("button", { name: "Hifadhi" }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Zed Newpupil");
      await page.goto(`${classUrl}?sq=Newpupil`);
      await expect(page.getByLabel("Ongeza mwanafunzi")).toContainText("Newpupil, Zed (B900)");
      await page.getByRole("button", { name: "Ongeza darasani" }).click();
      await expect(page.locator("#students")).toContainText("(13)");
      await expect(page.getByRole("link", { name: "Newpupil, Zed" })).toBeVisible();
      // Once enrolled, the same search offers nobody.
      await page.goto(`${classUrl}?sq=Newpupil`);
      await expect(page.getByText("Hakuna mwanafunzi anayeweza kuongezwa.")).toBeVisible();
    });
  });
});
