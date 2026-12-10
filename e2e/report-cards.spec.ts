import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser } from "@playwright/test";
import { at, login, loginAdminWithNewMfa } from "./helpers/auth";

/** href of the first report card link on a student's page, as seen by this user. */
async function cardHref(browser: Browser, host: string, user: string, admission: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await login(page, host, user);
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto(at(host, `/students?q=${admission}`));
  await page.getByRole("link", { name: new RegExp(admission) }).first().click();
  const href = await page.getByRole("link", { name: /Term 1|Xilli-dugsiyeed 1/ }).first().getAttribute("href");
  await ctx.close();
  return href!;
}

test.describe("report cards", () => {
  test("a parent reads a published card of their own child", async ({ page }) => {
    await login(page, "alpha.localhost", "parent.many");
    await page.goto(at("alpha.localhost", "/students?q=A0001"));
    await page.getByRole("link", { name: /A0001/ }).click();
    await page.getByRole("link", { name: /2026 · Term 1 · Published/ }).click();
    await expect(page).toHaveURL(/\/report-cards\/[0-9a-f-]{36}$/);
    await expect(page.getByTestId("card-status")).toHaveText("Published");
    await expect(page.getByText("Works hard and helps others.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Download PDF" })).toBeVisible();
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toEqual([]);
  });

  test("drafts, other families and other schools get not found", async ({ page, browser }) => {
    const draft = await cardHref(browser, "alpha.localhost", "teacher.multi", "A0002");
    const published = await cardHref(browser, "alpha.localhost", "parent.many", "A0001");

    // parent.many is the parent of A0002, but the card is still a draft.
    await login(page, "alpha.localhost", "parent.many");
    await expect(page).toHaveURL(/\/dashboard$/);
    expect((await page.goto(at("alpha.localhost", draft)))?.status()).toBe(404);

    // Another school's parent: not found on their own domain, signed out on Alpha's.
    const other = await browser.newContext();
    const p2 = await other.newPage();
    await login(p2, "bravo.localhost", "parent.bravo");
    await expect(p2).toHaveURL(/\/dashboard$/);
    expect((await p2.goto(at("bravo.localhost", published)))?.status()).toBe(404);
    expect((await p2.goto(at("bravo.localhost", `${published}/pdf`)))?.status()).toBe(404);
    await other.close();

    // A parent without children.
    const third = await browser.newContext();
    const p3 = await third.newPage();
    await login(p3, "alpha.localhost", "parent.nochild");
    await expect(p3).toHaveURL(/\/dashboard$/);
    expect((await p3.goto(at("alpha.localhost", published)))?.status()).toBe(404);
    expect((await p3.goto(at("alpha.localhost", `${published}/pdf`)))?.status()).toBe(404);
    await third.close();
  });

});

test.describe("report cards: changes", () => {
  // These change data or enroll MFA, so they run once (desktop) and never retry.
  test.describe.configure({ retries: 0 });

  test("a teacher edits a draft comment of their own class", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "state-changing test runs once");
    await login(page, "alpha.localhost", "teacher.multi");
    await page.goto(at("alpha.localhost", "/students?q=A0002"));
    await page.getByRole("link", { name: /A0002/ }).click();
    await page.getByRole("link", { name: /Term 1 · Draft/ }).click();
    await expect(page).toHaveURL(/\/report-cards\/[0-9a-f-]{36}$/);
    await page.getByLabel("Edit comment").fill("Reads every day.");
    await page.getByRole("button", { name: "Save comment" }).click();
    await expect(page.getByRole("status")).toHaveText("Comment saved.");
    await expect(page.getByLabel("Edit comment")).toHaveValue("Reads every day.");
    await expect(page.getByRole("button", { name: /Publish/ })).toHaveCount(0);
  });

  test("an admin publishes a card, the PDF is made and the parent can download it", async ({ page, browser }, info) => {
    test.skip(info.project.name !== "desktop", "state-changing test runs once");
    // Bravo is a Somali school. admin2.bravo: classes.spec already enrolls MFA for admin.bravo.
    await loginAdminWithNewMfa(page, "bravo.localhost", "admin2.bravo");
    await page.goto(at("bravo.localhost", "/students?q=B001"));
    await page.getByRole("link", { name: /B001/ }).click();
    await page.getByRole("link", { name: /Xilli-dugsiyeed 1 · Qabyo/ }).click();
    await expect(page).toHaveURL(/\/report-cards\/[0-9a-f-]{36}$/);
    const cardUrl = page.url();
    await page.getByRole("button", { name: "Baahi oo samee PDF" }).click();
    await expect(page.getByRole("status")).toContainText("Waa la baahiyay");
    await expect(page.getByTestId("card-status")).toHaveText("La baahiyay");
    // The admin is told how to update the PDF after a grade change; the parent is not.
    await expect(page.getByTestId("republish-hint")).toBeVisible();

    const ctx = await browser.newContext();
    const parent = await ctx.newPage();
    await login(parent, "bravo.localhost", "parent.bravo");
    await expect(parent).toHaveURL(/\/dashboard$/);
    await parent.goto(cardUrl);
    await expect(parent.getByTestId("card-status")).toHaveText("La baahiyay");
    await expect(parent.getByTestId("republish-hint")).toHaveCount(0);
    const res = await parent.request.get(`${cardUrl}/pdf`, { maxRedirects: 0 });
    expect(res.status()).toBe(303);
    const pdf = await parent.request.get(res.headers()["location"]!);
    expect(pdf.status()).toBe(200);
    expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
    await ctx.close();
  });
});

test("report card results: on a phone the assessment title is not squeezed beside the level", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await login(page, "alpha.localhost", "parent.many");
  await page.goto(at("alpha.localhost", "/students?q=A0001"));
  await page.getByRole("link", { name: /A0001/ }).click();
  await page.getByRole("link", { name: /Term 1 · Published/ }).first().click();
  const title = page.getByRole("region", { name: "Results" }).locator("li li > span").first();
  // One line of text, not one word per line.
  const box = await title.boundingBox();
  expect(box?.height ?? 0).toBeLessThan(32);
});
