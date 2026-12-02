import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { at, login, loginAdminWithNewMfa } from "./helpers/auth";

test.describe("year end and data export", () => {
  test.describe.configure({ retries: 0 });

  test("teachers and parents cannot open the year-end page", async ({ page }) => {
    await login(page, "alpha.localhost", "teacher.multi");
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto(at("alpha.localhost", "/year-end"));
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("an admin previews, then closes the year and students move up", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "state-changing test runs once");
    // Echo (leaving status) still has full admin access; one student in Grade 8 Green.
    await loginAdminWithNewMfa(page, "echo.localhost", "admin.echo");
    await page.getByRole("link", { name: "Close year" }).click();
    await expect(page.getByText("Current school year: 2026")).toBeVisible();
    await page.getByLabel("Name of the new school year").fill("2027");
    await page.getByLabel("First day").fill("2027-01-04");
    await page.getByLabel("Last day").fill("2027-11-26");
    await page.getByRole("button", { name: "Show preview" }).click();
    await expect(page.getByTestId("preview")).toContainText("Students moving up one grade: 1");
    await expect(page.getByTestId("preview")).toContainText("Students graduating: 0");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    // The preview changed nothing.
    await page.reload();
    await expect(page.getByText("Current school year: 2026")).toBeVisible();

    await page.getByRole("button", { name: "Close the year and move students up" }).click();
    await expect(page.getByRole("status")).toHaveText("Done. The new school year is open.");
    await expect(page.getByText("Current school year: 2027")).toBeVisible();

    // Export all school data: a zip with CSV files.
    await page.goto(at("echo.localhost", "/export"));
    await page.getByRole("button", { name: "Create export" }).click();
    await expect(page.getByRole("status")).toHaveText("Export ready.");
    const href = await page.getByTestId("exports").getByRole("link", { name: "Download" }).first().getAttribute("href");
    const res = await page.request.get(at("echo.localhost", href!), { maxRedirects: 0 });
    expect(res.status()).toBe(303);
    const zip = await page.request.get(res.headers()["location"]!);
    expect(zip.status()).toBe(200);
    expect((await zip.body()).subarray(0, 2).toString()).toBe("PK");
  });

  test("only school admins can open exports", async ({ page }) => {
    await login(page, "alpha.localhost", "teacher.multi");
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto(at("alpha.localhost", "/export"));
    await expect(page).toHaveURL(/\/dashboard$/);
    expect((await page.request.get(at("alpha.localhost", "/export/00000000-0000-0000-0000-000000000000"), { maxRedirects: 0 })).status()).toBe(404);
  });
});
