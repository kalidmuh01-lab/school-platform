import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { at, login, loginAdminWithNewMfa } from "./helpers/auth";

// Import PR C (docs/spec-import.md): every new school gets a "Get started" card, checked from real data.
// Foxtrot is a seeded school with only an admin and no data.
test("a teacher never sees the Get started card", async ({ page }) => {
  await login(page, "alpha.localhost", "teacher.multi");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId("get-started")).toHaveCount(0);
});

test.describe("new school admin", () => {
  test.describe.configure({ retries: 0 });
  test("all four steps open, then the students step is done after an import", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "state-changing test runs once");
    // Before two-step sign-in is done the menu is hidden (its pages would refuse); Sign out stays.
    await login(page, "foxtrot.localhost", "admin.foxtrot");
    await expect(page).toHaveURL(/\/mfa$/);
    await expect(page.getByRole("navigation", { name: "Main menu" })).toHaveCount(0);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login\?error=signed_out/);
    await loginAdminWithNewMfa(page, "foxtrot.localhost", "admin.foxtrot");
    await expect(page.getByRole("navigation", { name: "Main menu" })).toBeAttached();
    const card = page.getByTestId("get-started");
    await expect(card.getByRole("heading", { name: "Get started" })).toBeVisible();
    await expect(card).toContainText("0 of 4 steps done");
    for (const key of ["settings", "students", "staff", "classes"]) {
      await expect(page.getByTestId(`step-${key}`)).toHaveAttribute("data-done", "false");
    }
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await card.getByRole("link", { name: "2. Import students" }).click();
    await expect(page).toHaveURL(/\/import$/);
    const csv = "Admission number,First name,Last name\nF001,Tumaini,Newschool\n";
    // Our own translated file button and text, not the browser's "Choose File / No file chosen".
    await expect(page.getByTestId("file-name")).toHaveText("No file chosen");
    await page.getByLabel("File (.csv or .xlsx)").setInputFiles({ name: "s.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await expect(page.getByTestId("file-name")).toHaveText("s.csv");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("button", { name: "Check the file" }).click();
    await page.getByRole("button", { name: "Import 1 students" }).click();
    await expect(page.getByTestId("result-counts")).toHaveText("1 new, 0 updated, 0 not imported");

    await page.goto(at("foxtrot.localhost", "/dashboard"));
    await expect(page.getByTestId("step-students")).toHaveAttribute("data-done", "true");
    await expect(page.getByTestId("step-settings")).toHaveAttribute("data-done", "false");
    await expect(page.getByTestId("get-started")).toContainText("1 of 4 steps done");

    // Phone width: the admin's menu fits. Four tabs and "More"; the rest and Sign out live in the panel.
    await page.setViewportSize({ width: 360, height: 740 });
    const nav = page.getByRole("navigation", { name: "Main menu" });
    const more = nav.getByRole("button", { name: "More" });
    for (const name of ["Home", "Students", "Classes", "People"]) await expect(nav.getByRole("link", { name })).toBeInViewport();
    await expect(more).toBeInViewport({ ratio: 1 });
    await expect(nav.getByRole("link", { name: "Settings" })).toBeHidden();
    await expect(nav.getByRole("button", { name: "Sign out" })).toBeHidden();
    expect(await nav.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await more.click();
    await expect(more).toHaveAttribute("aria-expanded", "true");
    for (const name of ["Import", "Export data", "Settings"]) await expect(nav.getByRole("link", { name })).toBeInViewport();
    await expect(nav.getByRole("button", { name: "Sign out" })).toBeInViewport();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(nav.getByRole("link", { name: "Settings" })).toBeHidden();
    await expect(more).toBeFocused();

    await more.click();
    await nav.getByRole("link", { name: "Settings" }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await expect(nav.getByRole("link", { name: "Settings" })).toBeHidden();

    // Desktop width: the sidebar lists every page and Sign out; no "More".
    await page.setViewportSize({ width: 1280, height: 800 });
    for (const name of ["Home", "Students", "Classes", "People", "Import", "Export data", "Settings"]) await expect(nav.getByRole("link", { name })).toBeVisible();
    await expect(nav.getByRole("button", { name: "Sign out" })).toBeVisible();
    await expect(more).toBeHidden();

    // Every button on the admin's form pages is at least 44 px high (WCAG 2.5.5), phone width.
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(at("foxtrot.localhost", "/students"));
    await page.getByRole("link", { name: /Newschool/ }).click();
    await expect(page).toHaveURL(/\/students\/[0-9a-f-]{36}$/);
    // UI-REVIEW-2 item 9: a new school has no parents, so instead of a Link parent form that cannot
    // be sent the admin is told to invite the parent first, with a link to People.
    await expect(page.getByRole("button", { name: "Link parent" })).toHaveCount(0);
    await expect(page.getByText("No parents are invited yet. Invite the parent first, then link them here.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Invite a parent" })).toHaveAttribute("href", "/members");
    for (const path of [null, "/settings", "/export", "/year-end", "/import"]) {
      if (path) await page.goto(at("foxtrot.localhost", path));
      // On the student page the "Invite a parent" pill stands where the Link parent button was.
      const targets = path ? "main button:visible" : "main button:visible, main a[href='/members']:visible";
      const heights = await page.locator(targets).evaluateAll((bs) =>
        bs.map((b) => [b.textContent?.trim() ?? "", Math.round(b.getBoundingClientRect().height)] as const));
      // A new school has no year to close yet, so the year-end page may have no button.
      if (path !== "/year-end") expect(heights.length, `buttons on ${path ?? "student page"}`).toBeGreaterThan(0);
      for (const [name, h] of heights) expect(h, `"${name}" on ${path ?? "student page"}`).toBeGreaterThanOrEqual(44);
    }

    // Settings: empty steps are open; a step with entries folds away and shows a count.
    await page.goto(at("foxtrot.localhost", "/settings"));
    const steps = page.locator("main details");
    await expect(steps).toHaveCount(5);
    for (const d of await steps.all()) {
      const hasEntries = /added/.test(await d.locator("summary").innerText());
      if (hasEntries) await expect(d).not.toHaveAttribute("open", "");
      else await expect(d).toHaveAttribute("open", "");
    }
    await expect(page.locator("details#programs")).toHaveAttribute("open", "");
    await expect(page.locator("main input[placeholder]:not([type=search])")).toHaveCount(1); // only the year, a number
    const programs = page.locator("details#programs");
    await programs.getByLabel("Name").fill("Day school");
    await programs.getByRole("button", { name: "Add" }).click();
    await expect(page.getByRole("status")).toBeVisible();
    await expect(programs).toHaveAttribute("open", "");
    await expect(programs.locator("summary")).toContainText("1 added");
    await page.goto(at("foxtrot.localhost", "/settings"));
    await expect(programs).not.toHaveAttribute("open", "");
    await programs.locator("summary").click();
    await expect(programs.getByText("Day school")).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
});

