import { expect, test, type Page } from "@playwright/test";
import { waitForLink } from "./helpers/mail";
import { totp } from "./helpers/totp";

const port = Number(process.env.PORT ?? 3000);
const at = (host: string, path = "/") => `http://${host}:${port}${path}`;

async function login(page: Page, host: string, user: string) {
  await page.goto(at(host, "/login"));
  await page.getByLabel("Email").fill(`${user}@example.test`);
  await page.getByLabel("Password").fill("Fake-password-123");
  await page.getByRole("button", { name: "Sign in" }).click();
}

test.describe("invitations", () => {
  test.describe.configure({ retries: 0, mode: "serial" });

  test("a teacher cannot open the people page", async ({ page }) => {
    await login(page, "alpha.localhost", "teacher.multi");
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto(at("alpha.localhost", "/members"));
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("an admin invites a teacher, who sets a password and gets in", async ({ page, browser }, info) => {
    test.skip(info.project.name !== "desktop", "state-changing test runs once");
    await login(page, "alpha.localhost", "admin1.alpha");
    await expect(page).toHaveURL(/\/mfa$/);
    const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
    await page.getByLabel("6-digit code").fill(totp(secret));
    await page.getByRole("button", { name: "Verify" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    // Admin home: no duplicate "Classes not marked" tile (it is under "Needs you"), counts use the
    // right singular/plural, and "Present today" is a percentage only once a class is marked.
    const glance = page.getByRole("region", { name: "At a glance" });
    await expect(glance.getByText("Classes", { exact: true })).toBeVisible();
    await expect(glance.getByText("Classes not marked", { exact: true })).toHaveCount(0);
    for (const label of await page.getByRole("complementary").getByRole("link").allTextContents()) {
      expect(label).not.toMatch(/^1 (invitations|classes) /);
    }
    const present = (await glance.getByText("Present today", { exact: true }).locator("..").innerText());
    expect(present).toMatch(/–|\d+%/);

    // Phone width: today's attendance is a list of rows, nothing scrolls sideways.
    await page.setViewportSize({ width: 360, height: 740 });
    const rows = page.getByTestId("attendance-today-list").getByRole("link");
    expect(await rows.count()).toBeGreaterThan(0);
    await expect(rows.first()).toBeVisible();
    await expect(page.locator("main table")).toBeHidden();
    expect(await page.getByTestId("attendance-today-list").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.getByTestId("attendance-today-list")).toBeHidden();

    await page.getByRole("navigation").getByRole("link", { name: "People" }).click();
    const email = `new.teacher.${Date.now()}@example.test`;
    await page.getByLabel("Name", { exact: true }).fill("Nuru Newteacher");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Role").selectOption("teacher");
    await page.getByRole("button", { name: "Send invitation" }).click();
    await expect(page.getByRole("status")).toHaveText("Invitation sent.");
    // UI-REVIEW-2 item 1: the invited person shows with the typed name and the email, never "-".
    const newRow = page.getByRole("row").filter({ hasText: "Nuru Newteacher" });
    await expect(newRow).toContainText(email);

    // Inviting the same person again is refused.
    await page.getByLabel("Name", { exact: true }).fill("Nuru Newteacher");
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Send invitation" }).click();
    await expect(page.locator("main").getByRole("alert")).toContainText("already has this role");

    const link = await waitForLink(email);
    expect(link.startsWith(at("alpha.localhost", "/auth/confirm"))).toBe(true);

    // R21: an email security scanner opens the link first (plain GET). That must not use up the token.
    const scanner = await browser.newContext();
    const scanned = await scanner.request.get(link);
    expect(scanned.ok()).toBe(true);
    await scanner.close();

    const invitee = await browser.newContext();
    const p2 = await invitee.newPage();
    await p2.goto(link);
    await expect(p2).toHaveURL(/\/auth\/continue/);
    await p2.getByRole("button", { name: "Continue" }).click();
    await expect(p2).toHaveURL(/\/set-password$/);
    await p2.getByLabel(/^New password/).fill("short");
    await p2.getByLabel("Repeat the password").fill("short");
    // Browser validation blocks short passwords; the server checks too.
    await p2.getByLabel(/^New password/).fill("Another-fake-pass-1");
    await p2.getByLabel("Repeat the password").fill("Another-fake-pass-1");
    await p2.getByRole("button", { name: "Save password" }).click();
    await expect(p2).toHaveURL(/\/dashboard$/);
    await expect(p2.getByTestId("roles")).toContainText("Teacher");

    // The same invite link cannot be used twice.
    const p3 = await (await browser.newContext()).newPage();
    await p3.goto(link);
    await p3.getByRole("button", { name: "Continue" }).click();
    await expect(p3).toHaveURL(/error=invalid/);

    // The admin disables the new teacher; the teacher loses access.
    await page.reload();
    const row = page.getByRole("row").filter({ hasText: "Active" }).filter({ hasText: "Teacher" }).last();
    await row.getByRole("button", { name: "Disable" }).click();
    await expect(page.getByRole("status")).toHaveText("Access removed.");
    await p2.goto(at("alpha.localhost", "/dashboard"));
    await expect(p2).toHaveURL(/error=no_membership/);
    await invitee.close();
  });
});
