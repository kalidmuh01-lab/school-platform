import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { at, login, loginAdminWithNewMfa } from "./helpers/auth";
import { waitForLink } from "./helpers/mail";

// Super admin console on the admin host. Only the super admin with MFA may use it.
test.describe("super admin console", () => {
  test.describe.configure({ retries: 0, mode: "serial" });

  test("a school admin is refused on the admin host and its console pages", async ({ page }) => {
    await login(page, "admin.localhost", "admin1.alpha");
    await expect(page).toHaveURL(/error=no_membership/);
    await page.goto(at("admin.localhost", "/platform/schools"));
    await expect(page).toHaveURL(/\/login/);
  });

  test("the console does not exist on a school's own domain", async ({ page }) => {
    await login(page, "alpha.localhost", "teacher.multi");
    await expect(page).toHaveURL(/\/dashboard$/);
    const res = await page.goto(at("alpha.localhost", "/platform/schools"));
    expect(res?.status()).toBe(404);
  });

  test("super admin creates a school, invites its admin, suspends and reactivates it", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "state-changing test runs once");
    await loginAdminWithNewMfa(page, "admin.localhost", "super");

    // Console menu and dashboard.
    await page.getByRole("navigation").getByRole("link", { name: "Schools" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Schools" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Alpha Academy (large)" })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    // Create.
    const slug = `e2e-${Date.now().toString(36)}`;
    await page.getByRole("link", { name: "New school", exact: true }).click();
    await page.getByLabel("School name").fill(`E2E School ${slug}`);
    await page.getByLabel("Address").fill(slug);
    await page.getByLabel(/^Kenya CBC/).check();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "Create school" }).click();
    await expect(page.locator("main").getByRole("status")).toHaveText("School created.");
    await expect(page.getByRole("heading", { level: 1, name: `E2E School ${slug}` })).toBeVisible();
    await expect(page.getByText(`${slug}.localhost`)).toBeVisible();

    // The same address again is refused.
    await page.goto(at("admin.localhost", "/platform/schools/new"));
    await page.getByLabel("School name").fill("Duplicate");
    await page.getByLabel("Address").fill(slug);
    await page.getByRole("button", { name: "Create school" }).click();
    await expect(page.locator("main").getByRole("alert")).toContainText("already used");

    // Invite the school's admin; the email links to the new school's own domain.
    await page.goto(at("admin.localhost", `/platform/schools?q=${slug}`));
    await page.getByRole("link", { name: `E2E School ${slug}` }).click();
    const email = `admin.${slug}@example.test`;
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Invite admin" }).click();
    await expect(page.locator("main").getByRole("status")).toHaveText("Invitation sent.");
    await expect(page.getByText(email)).toBeVisible();
    expect((await waitForLink(email)).startsWith(at(`${slug}.localhost`, "/auth/confirm"))).toBe(true);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    // Suspend: the school's domain refuses sign-in. Reactivate again.
    // Suspending asks first (UI-REVIEW-2 item 8).
    await expect(page.getByRole("button", { name: "Suspend school" })).toHaveCount(0);
    await page.locator("summary", { hasText: "Suspend school" }).click();
    await expect(page.locator("main").getByText("Are you sure?")).toBeVisible();
    await page.getByRole("button", { name: "Suspend school" }).click();
    await expect(page.locator("main").getByRole("status")).toHaveText("School suspended.");
    await expect(page.locator("main").getByText("Suspended", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Reactivate school" }).click();
    await expect(page.locator("main").getByRole("status")).toHaveText("School reactivated.");

    // Deletion needs the address typed; a wrong one is refused.
    await page.getByLabel(/Type the address/).fill("wrong");
    await page.getByRole("button", { name: "Request deletion" }).click();
    await expect(page.locator("main").getByRole("alert")).toContainText("does not match");
    await page.getByLabel(/Type the address/).fill(slug);
    await page.getByRole("button", { name: "Request deletion" }).click();
    await expect(page.locator("main").getByRole("status")).toContainText("Deletion requested");
    await expect(page.getByText(/Will be deleted on \d{4}-\d{2}-\d{2}/)).toBeVisible();

    // Error log opens (super admin reads it).
    await page.getByRole("navigation").getByRole("link", { name: "Error log" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Error log" })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
});
