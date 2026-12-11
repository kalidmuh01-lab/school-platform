import { expect, test } from "@playwright/test";
import { at, login, loginAdminWithNewMfa } from "./helpers/auth";

// Bravo is a Somali school, so the UI text below is Somali.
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
      await expect(page.getByText("Raadi si aad u hesho arday aad ku darto.")).toBeVisible();

      // Everyone in Bravo is already in Blue: a search finds nobody to add.
      await page.getByPlaceholder("Ku raadi ardayga magac ama lambarka diiwaangelinta").fill("B001");
      await page.getByRole("button", { name: "Raadi", exact: true }).click();
      await expect(page).toHaveURL(/sq=B001/);
      await expect(page.getByText("Ma jiraan arday ku habboon oo lagu dari karo.")).toBeVisible();

      // Filter syntax in the search is harmless.
      await page.goto(`${classUrl}?sq=${encodeURIComponent("a,school_id.neq.x")}`);
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Blue");

      // A new student shows up in the search and can be added.
      await page.goto(at("bravo.localhost", "/students/new"));
      await page.getByLabel("Lambarka diiwaangelinta").fill("B900");
      await page.getByLabel("Magaca hore").fill("Zed");
      await page.getByLabel("Magaca dambe").fill("Newpupil");
      await page.getByRole("button", { name: "Kaydi" }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Zed Newpupil");
      await page.goto(`${classUrl}?sq=Newpupil`);
      await expect(page.getByLabel("Ku dar arday")).toContainText("Newpupil, Zed (B900)");
      await page.getByRole("button", { name: "Ku dar fasalka" }).click();
      await expect(page.locator("#students")).toContainText("(13)");
      await expect(page.getByRole("link", { name: "Newpupil, Zed" })).toBeVisible();
      // Once enrolled, the same search offers nobody.
      await page.goto(`${classUrl}?sq=Newpupil`);
      await expect(page.getByText("Ma jiraan arday ku habboon oo lagu dari karo.")).toBeVisible();

      // UI-REVIEW-2 item 8: removing a teacher, a guardian link or a setting asks first. One tap
      // only opens the question; nothing is removed until "Ka saar" inside it is pressed.
      const asksFirst = async (scope: import("@playwright/test").Locator) => {
        await expect(scope.getByRole("button", { name: "Ka saar" })).toHaveCount(0);
        await scope.locator("summary", { hasText: "Ka saar" }).first().click();
        await expect(scope.getByText("Ma hubtaa?").first()).toBeVisible();
        await expect(scope.getByRole("button", { name: "Ka saar" }).first()).toBeVisible();
      };
      await page.goto(classUrl);
      const teacherRow = page.locator("main li").filter({ has: page.locator("summary") });
      const teachers = await teacherRow.count();
      expect(teachers).toBeGreaterThan(0);
      await asksFirst(teacherRow.first());
      await page.reload();
      await expect(teacherRow).toHaveCount(teachers);

      await page.goto(at("bravo.localhost", "/students?q=B001"));
      await page.getByRole("link", { name: /B001/ }).click();
      await asksFirst(page.locator("main li").filter({ has: page.locator("summary") }).first());

      await page.goto(at("bravo.localhost", "/settings#subjects"));
      const subjects = page.locator("#subjects");
      if ((await subjects.getAttribute("open")) === null) await subjects.locator(":scope > summary").click();
      await asksFirst(subjects.locator("li").first());
    });
  });
});
