import { expect, test } from "@playwright/test";
import { at, login, loginAdminWithNewMfa } from "./helpers/auth";

test.describe("students", () => {
  test("a parent sees only their own children and gets not found for others", async ({ page, browser }) => {
    // Get the id of a child in another family (Alpha) and in another school (Bravo).
    const other = await browser.newContext();
    const p2 = await other.newPage();
    await login(p2, "bravo.localhost", "parent.bravo");
    await p2.goto(at("bravo.localhost", "/students"));
    const bravoChild = await p2.getByRole("link", { name: /Ali|Hassan|Salim/ }).first().getAttribute("href");
    await other.close();

    await login(page, "alpha.localhost", "parent.many");
    await page.goto(at("alpha.localhost", "/students"));
    await expect(page.getByRole("listitem")).toHaveCount(2);
    const ownChild = await page.getByRole("listitem").first().getByRole("link").getAttribute("href");
    const res = await page.goto(at("alpha.localhost", ownChild!));
    expect(res?.status()).toBe(200);
    await expect(page.getByText(/^A000\d+$/)).toBeVisible();

    // Another school's child id on our domain, and on its own domain with our session.
    expect((await page.goto(at("alpha.localhost", bravoChild!)))?.status()).toBe(404);
    await page.goto(at("bravo.localhost", bravoChild!));
    await expect(page).toHaveURL(/\/login$/);
    // A made-up id.
    expect((await page.goto(at("alpha.localhost", "/students/00000000-0000-0000-0000-000000000000")))?.status()).toBe(404);
    expect((await page.goto(at("alpha.localhost", "/students/not-a-uuid")))?.status()).toBe(404);
  });

  test("a parent without children sees none and cannot add students", async ({ page }) => {
    await login(page, "alpha.localhost", "parent.nochild");
    await page.goto(at("alpha.localhost", "/students"));
    await expect(page.getByTestId("no-children")).toHaveText("No children are linked to your account yet. Ask your school to link your child.");
    await expect(page.getByRole("search")).toHaveCount(0);
    await page.goto(at("alpha.localhost", "/students/new"));
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("search cannot be used to inject filters", async ({ page }) => {
    await login(page, "alpha.localhost", "parent.many");
    await page.goto(at("alpha.localhost", "/students?q=" + encodeURIComponent("a,school_id.neq.x")));
    // The page renders normally (a parent's list is titled "My children").
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("My children");
  });

  test.describe("admin", () => {
    test.describe.configure({ retries: 0 });
    test("an admin adds a student; a forged school_id field is ignored", async ({ page }, info) => {
      test.skip(info.project.name !== "desktop", "state-changing test runs once");
      await loginAdminWithNewMfa(page, "charlie.localhost", "admin.charlie");
      await page.goto(at("charlie.localhost", "/students/new"));
      // Add a hidden school_id pointing at Alpha, as an attacker would.
      await page.locator("main form").evaluate((f) => {
        const i = document.createElement("input");
        i.type = "hidden"; i.name = "school_id"; i.value = "5c000000-0000-0000-0000-000000000001";
        f.appendChild(i);
      });
      await page.getByLabel("Admission number").fill("C777");
      await page.getByLabel("First name").fill("Fake");
      await page.getByLabel("Last name").fill("Pupil");
      // Date of birth is optional: it reads day, month, year, can be cleared, and is sent as ISO.
      const dob = page.getByLabel("Date of birth");
      await expect(page.getByTestId("date-date_of_birth")).toHaveText("Choose a date");
      await dob.fill("2015-03-07");
      await expect(page.getByTestId("date-date_of_birth")).toHaveText("07 Mar 2015");
      await page.getByRole("button", { name: "Clear date" }).click();
      await expect(dob).toHaveValue("");
      await expect(page.getByTestId("date-date_of_birth")).toHaveText("Choose a date");
      await dob.fill("2015-03-07");
      await page.getByRole("button", { name: "Save" }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Fake Pupil");
      await expect(page.locator("dd").filter({ hasText: "07 Mar 2015" })).toHaveCount(1);
      // UI-REVIEW-2 item 9: Charlie has no parents yet, so instead of a form that cannot be sent the
      // admin is told to invite the parent first, with a link to People.
      await expect(page.getByRole("button", { name: "Link parent" })).toHaveCount(0);
      await expect(page.getByText("No parents are invited yet. Invite the parent first, then link them here.")).toBeVisible();
      await expect(page.getByRole("link", { name: "Invite a parent" })).toHaveAttribute("href", "/members");
      await page.goto(at("charlie.localhost", "/students?q=C777"));
      await expect(page.getByRole("listitem")).toHaveCount(1);

      // Same admission number again is refused.
      await page.goto(at("charlie.localhost", "/students/new"));
      await page.getByLabel("Admission number").fill("C777");
      await page.getByLabel("First name").fill("Dup");
      await page.getByLabel("Last name").fill("Pupil");
      await page.getByRole("button", { name: "Save" }).click();
      await expect(page.locator("main").getByRole("alert")).toContainText("already used");
    });
  });
});
