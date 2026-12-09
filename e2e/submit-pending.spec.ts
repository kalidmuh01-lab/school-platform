import { expect, test, type Page, type Route } from "@playwright/test";
import { at, login } from "./helpers/auth";

// On a slow connection a submit button must show it is working and ignore a second tap, so a
// teacher on a cheap phone does not send the same form twice. The network is held open by the test.
// While a page load is held, Playwright cannot read the old page, so for those forms a small script
// in the page records the busy state (in sessionStorage, which survives the load) and taps again.

/** Holds every matching request until release() is called; counts them. */
async function hold(page: Page, match: (r: Route) => boolean) {
  let count = 0;
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route("**/*", async (route) => {
    if (!match(route)) return route.fallback();
    count++;
    await gate;
    await route.fallback();
  });
  return { count: () => count, release };
}

/** In the page: when the button turns busy, note it and tap it again (that tap must send nothing). */
async function watchBusy(page: Page, name: string) {
  await page.getByRole("button", { name, exact: true }).evaluate((b) => {
    sessionStorage.removeItem("busy-seen");
    new MutationObserver(() => {
      if (b.getAttribute("aria-busy") === "true" && !sessionStorage.getItem("busy-seen")) {
        sessionStorage.setItem("busy-seen", "1");
        (b as HTMLButtonElement).click();
      }
    }).observe(b, { attributes: true });
  });
}

test("sign in: the button shows it is working and a second tap sends nothing", async ({ page }) => {
  await page.goto(at("alpha.localhost", "/login"));
  await page.getByLabel("Email").fill("teacher.multi@example.test");
  await page.getByLabel("Password").fill("Fake-password-123");
  const held = await hold(page, (r) => r.request().method() === "POST" && r.request().url().endsWith("/login/submit"));
  await watchBusy(page, "Sign in");
  await page.getByRole("button", { name: "Sign in" }).click({ noWaitAfter: true });
  await page.waitForTimeout(500);
  expect(held.count()).toBe(1);
  held.release();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(await page.evaluate(() => sessionStorage.getItem("busy-seen"))).toBe("1");
});

test("a search form (GET) shows it is working until the new page loads", async ({ page }) => {
  await login(page, "alpha.localhost", "teacher.multi");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto(at("alpha.localhost", "/students"));
  await page.getByRole("searchbox").fill("Baraka");
  const held = await hold(page, (r) => r.request().isNavigationRequest() && r.request().url().includes("/students?q="));
  await watchBusy(page, "Search");
  await page.getByRole("button", { name: "Search", exact: true }).click({ noWaitAfter: true });
  await page.waitForTimeout(500);
  expect(held.count()).toBe(1);
  held.release();
  await expect(page).toHaveURL(/q=Baraka/);
  expect(await page.evaluate(() => sessionStorage.getItem("busy-seen"))).toBe("1");
  await expect(page.getByRole("button", { name: "Search", exact: true })).not.toHaveAttribute("aria-busy");
});

test("a server action form shows it is working and sends once", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "state-changing test runs once");
  await login(page, "alpha.localhost", "teacher.multi");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto(at("alpha.localhost", "/classes"));
  await page.getByRole("link", { name: "Grade 4 East" }).click();
  await page.getByRole("link", { name: "Grades" }).first().click();
  await page.getByLabel("Title").fill(`Pending test ${Date.now()}`);
  const held = await hold(page, (r) => r.request().method() === "POST" && !!r.request().headers()["next-action"]);
  const button = page.getByRole("button", { name: "Add", exact: true });
  await button.click();
  await expect(button).toHaveAttribute("aria-busy", "true");
  await button.click({ force: true });
  await page.waitForTimeout(300);
  expect(held.count()).toBe(1);
  held.release();
  // Created once: the action opens the new assessment.
  await expect(page).toHaveURL(/\/assessments\/[0-9a-f-]{36}$/, { timeout: 15_000 });
});
