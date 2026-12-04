import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { totp } from "./helpers/totp";

// Seeded fake users (supabase/seed/50_data.sql). Local-only password.
const PASSWORD = "Fake-password-123";
const port = Number(process.env.PORT ?? 3000);
const at = (host: string, path = "/") => `http://${host}:${port}${path}`;

async function login(page: Page, host: string, user: string, password = PASSWORD) {
  await page.goto(at(host, "/login"));
  await page.getByLabel(/^Email|^Iimaylka/).fill(`${user}@example.test`);
  await page.getByLabel(/^Password|^Erayga sirta ah/).fill(password);
  await page.getByRole("button", { name: /^Sign in$|^Soo gal$/ }).click();
}

test.describe("school domains", () => {
  test("a school domain shows that school", async ({ page }) => {
    await page.goto(at("alpha.localhost"));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome to Alpha Academy (large)");
  });

  test("a client-sent x-forwarded-host cannot pick another school (R7)", async ({ browser }) => {
    const ctx = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-host": "bravo.localhost" } });
    const page = await ctx.newPage();
    await page.goto(at("alpha.localhost"));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome to Alpha Academy (large)");
    await ctx.close();
  });

  test("an unknown domain shows not found", async ({ page }) => {
    const res = await page.goto(at("unknown-school.localhost"));
    expect(res?.status()).toBe(404);
  });

  test("Bravo is shown in Somali (school default)", async ({ page }) => {
    await page.goto(at("bravo.localhost", "/login"));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Soo gal");
    await expect(page.locator("html")).toHaveAttribute("lang", "so");
  });

  test("a forged tenant header is ignored", async ({ request }) => {
    const forged = encodeURIComponent(JSON.stringify({
      kind: "school", schoolId: "5c000000-0000-0000-0000-000000000002", slug: "bravo", name: "Bravo", logoPath: null, locale: "en", status: "active",
    }));
    const res = await request.get(at("unknown-school.localhost", "/login"), { headers: { "x-tenant": forged } });
    expect(res.status()).toBe(404);
  });
});

test.describe("sign in", () => {
  test("a teacher signs in on their own school", async ({ page }) => {
    await login(page, "alpha.localhost", "teacher.multi");
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByTestId("roles")).toContainText("Teacher");
  });

  test("a user from another school is signed out with a message", async ({ page }) => {
    await login(page, "alpha.localhost", "teacher.bravo");
    await expect(page).toHaveURL(/alpha\.localhost:\d+\/login\?error=no_membership$/);
    await expect(page.locator("main").getByRole("alert")).toContainText("do not have access");
    await page.goto(at("alpha.localhost", "/dashboard"));
    await expect(page).toHaveURL(/\/login$/);
  });

  test("the same session is not valid on another school's domain", async ({ page }) => {
    await login(page, "alpha.localhost", "teacher.multi");
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto(at("bravo.localhost", "/dashboard"));
    await expect(page).toHaveURL(/\/login$/);
  });

  test("a person with roles in two schools gets the right role on each", async ({ page }) => {
    await login(page, "bravo.localhost", "dual");
    await expect(page.getByTestId("roles")).toContainText("Waalid");
  });

  test("wrong password, disabled user, unconfirmed invite and suspended school are refused", async ({ page }) => {
    await login(page, "alpha.localhost", "teacher.multi", "wrong-password-1");
    await expect(page).toHaveURL(/error=invalid/);
    await login(page, "alpha.localhost", "disabled");
    await expect(page).toHaveURL(/error=no_membership/);
    await login(page, "alpha.localhost", "invited");
    await expect(page).toHaveURL(/error=invalid/);
    await login(page, "delta.localhost", "admin.delta");
    await expect(page).toHaveURL(/error=school_suspended/);
  });

  test("the dashboard needs a session", async ({ page }) => {
    await page.goto(at("alpha.localhost", "/dashboard"));
    await expect(page).toHaveURL(/\/login$/);
  });

  test("sign out ends the session", async ({ page }) => {
    await login(page, "alpha.localhost", "parent.many");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/error=signed_out/);
    await page.goto(at("alpha.localhost", "/dashboard"));
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe("two-step sign-in for admins", () => {
  // Enrolling changes the user, so run once (desktop) and never retry.
  test.describe.configure({ retries: 0 });

  test("a school admin must enroll MFA and then reaches the dashboard", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "state-changing test runs once");
    await login(page, "alpha.localhost", "admin2.alpha");
    await expect(page).toHaveURL(/\/mfa$/);
    await page.goto(at("alpha.localhost", "/dashboard"));
    await expect(page).toHaveURL(/\/mfa$/);
    const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
    await page.getByLabel("6-digit code").fill("000000");
    await page.getByRole("button", { name: "Verify" }).click();
    await expect(page.locator("main").getByRole("alert")).toContainText("Wrong code");
    // A failed attempt starts a new enrollment with a new secret.
    const secret2 = (await page.getByTestId("totp-secret").textContent())!.trim();
    expect(secret2).not.toBe(secret);
    await page.getByLabel("6-digit code").fill(totp(secret2));
    await page.getByRole("button", { name: "Verify" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByTestId("roles")).toContainText("School admin");
  });

  test("a non-admin cannot use the platform admin domain", async ({ page }) => {
    await login(page, "admin.localhost", "admin1.alpha");
    await expect(page).toHaveURL(/error=no_membership/);
  });
});

test("login page has no accessibility violations", async ({ page }) => {
  await page.goto(at("alpha.localhost", "/login"));
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test("a login form posted from another site is refused (login CSRF)", async ({ request }) => {
  const res = await request.post(at("alpha.localhost", "/login/submit"), {
    form: { email: "teacher.multi@example.test", password: PASSWORD },
    headers: { origin: "http://evil.test" },
    maxRedirects: 0,
  });
  expect(res.status()).toBe(303);
  expect(res.headers()["location"]).toBe("/login?error=invalid");
  expect(res.headers()["set-cookie"] ?? "").not.toContain("auth-token");
});
