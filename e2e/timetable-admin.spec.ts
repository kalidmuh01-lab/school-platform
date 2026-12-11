import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { at, login, loginAdminWithNewMfa } from "./helpers/auth";

// Step 3.4: the school admin sets lesson times and builds a class timetable.
// Golf is a seeded English school with classes, terms, subjects and two teachers, but no lesson
// times. Its own admin, so this MFA enrollment does not clash with other specs.
const GOLF = "golf.localhost";
const BRAVO_ID = "5c000000-0000-0000-0000-000000000002";

async function addLesson(page: Page, o: { day: string; time: string; subject: string; teacher?: string; room?: string }) {
  const form = page.locator("#add-lesson");
  await form.getByLabel("Day").selectOption({ label: o.day });
  await form.getByLabel("Lesson time").selectOption({ label: o.time });
  await form.getByLabel("Subject").selectOption({ label: o.subject });
  await form.getByLabel("Teacher").selectOption({ label: o.teacher ?? "No teacher" });
  await form.getByLabel("Room").fill(o.room ?? "");
  await form.getByRole("button", { name: "Add lesson" }).click();
}

async function openTimetable(page: Page, className: string) {
  await page.goto(at(GOLF, "/classes"));
  await page.getByRole("link", { name: new RegExp(`Grade 6 ${className}`) }).click();
  await page.getByRole("link", { name: /^Timetable/ }).click();
  await expect(page).toHaveURL(/\/classes\/[0-9a-f-]{36}\/timetable/);
}

test.describe("timetable editor", () => {
  test.describe.configure({ retries: 0, mode: "serial" });
  let northUrl = "";

  test("an admin adds lesson times and builds a class timetable", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "state-changing test runs once");
    await loginAdminWithNewMfa(page, GOLF, "admin.golf");

    // No lesson times yet: the page says where to add them.
    await openTimetable(page, "North");
    northUrl = new URL(page.url()).pathname;
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Grade 6 North");
    await expect(page.locator("#add-lesson")).toHaveCount(0);
    await page.getByRole("link", { name: "Add lesson times" }).click();
    await expect(page).toHaveURL(/\/settings#periods$/);

    // Settings: lesson times.
    const periods = page.locator("#periods");
    await expect(periods).toHaveAttribute("open", "");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    for (const [name, start, end, order] of [["Lesson 1", "08:00", "08:40", "1"], ["Lesson 2", "08:40", "09:20", "2"]] as const) {
      await periods.getByLabel("Name").fill(name);
      await periods.getByLabel("Start").fill(start);
      await periods.getByLabel("End").fill(end);
      await periods.getByLabel("Order").fill(order);
      await periods.getByRole("button", { name: "Add" }).click();
      await expect(page.locator("main").getByRole("status")).toHaveText("Saved.");
    }
    await expect(page.locator("#periods li")).toHaveText([/Lesson 1\s*08:00–08:40/, /Lesson 2\s*08:40–09:20/]);
    // A lesson time that ends before it starts is refused.
    await periods.getByLabel("Name").fill("Backwards");
    await periods.getByLabel("Start").fill("10:00");
    await periods.getByLabel("End").fill("09:00");
    await periods.getByLabel("Order").fill("3");
    await periods.getByRole("button", { name: "Add" }).click();
    await expect(page.locator("main").getByRole("alert")).toHaveText("Check the fields and try again.");
    await expect(page.locator("#periods li")).toHaveCount(2);

    // The class timetable: today is in term 3 of Golf's 2026, so term 3 is shown.
    await page.goto(at(GOLF, northUrl));
    await expect(page.getByLabel("Term")).toHaveValue(/[0-9a-f-]{36}/);
    await expect(page.getByLabel("Term").locator("option:checked")).toHaveText("Term 3");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await addLesson(page, { day: "Monday", time: "Lesson 1 (08:00–08:40)", subject: "Mathematics", teacher: "Tomas Teacher", room: "R1" });
    await expect(page.locator("main").getByRole("status")).toHaveText("Saved.");
    const table = page.getByRole("table", { name: "Timetable" });
    const cell = table.getByRole("row", { name: /Lesson 1/ }).getByRole("cell").nth(0);
    await expect(cell).toContainText("Mathematics");
    await expect(cell).toContainText("R1");
    await expect(cell).toContainText("Tomas Teacher");
    await expect(table.getByRole("columnheader")).toHaveText(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]);

    // The same slot twice is refused.
    await addLesson(page, { day: "Monday", time: "Lesson 1 (08:00–08:40)", subject: "English" });
    await expect(page.locator("main").getByRole("alert")).toHaveText("This class already has a lesson at that time. Remove it first.");

    // A forged school_id field is ignored: the lesson is saved in Golf.
    await page.locator("#add-lesson form").evaluate((f, bravo) => {
      const i = document.createElement("input");
      i.type = "hidden"; i.name = "school_id"; i.value = bravo;
      f.appendChild(i);
    }, BRAVO_ID);
    await addLesson(page, { day: "Tuesday", time: "Lesson 2 (08:40–09:20)", subject: "English", room: "R2" });
    await expect(page.locator("main").getByRole("status")).toHaveText("Saved.");
    await expect(table.getByRole("row", { name: /Lesson 2/ }).getByRole("cell").nth(1)).toContainText("English");

    // A forged class id is refused and nothing is saved.
    await page.locator("#add-lesson input[name=classId]").evaluate((i) => { (i as HTMLInputElement).value = "00000000-0000-4000-8000-000000000000"; });
    await addLesson(page, { day: "Wednesday", time: "Lesson 1 (08:00–08:40)", subject: "English" });
    // The class is not in this school, so the answer is "not found", never another school's page.
    await expect(page).toHaveURL(/00000000-0000-4000-8000-000000000000\/timetable\?.*error=invalid_input/);
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("Grade 6 North");
    await page.goto(at(GOLF, northUrl));
    await expect(table.getByRole("row", { name: /Lesson 1/ }).getByRole("cell").nth(2)).toHaveText("");

    // A teacher cannot be in two classes at once.
    await openTimetable(page, "South");
    await addLesson(page, { day: "Monday", time: "Lesson 1 (08:00–08:40)", subject: "English", teacher: "Tomas Teacher" });
    await expect(page.locator("main").getByRole("alert")).toHaveText("This teacher already has a lesson in another class at that time.");
    await addLesson(page, { day: "Monday", time: "Lesson 1 (08:00–08:40)", subject: "English", teacher: "Uma Teacher" });
    await expect(page.locator("main").getByRole("status")).toHaveText("Saved.");

    // A lesson time in use cannot be removed.
    await page.goto(at(GOLF, "/settings#periods"));
    // A step with entries starts folded.
    await expect(page.locator("#periods")).not.toHaveAttribute("open", "");
    await page.locator("#periods summary").click();
    await page.locator("#periods li").filter({ hasText: "Lesson 2" }).getByRole("button", { name: "Remove" }).click();
    await expect(page.locator("main").getByRole("alert")).toHaveText("It is in use and cannot be removed.");

    // Removing a lesson.
    await page.goto(at(GOLF, northUrl));
    await page.getByRole("button", { name: "Remove Mathematics, Monday, Lesson 1" }).click();
    await expect(page.locator("main").getByRole("status")).toHaveText("Saved.");
    await expect(table.getByRole("row", { name: /Lesson 1/ }).getByRole("cell").nth(0)).toHaveText("");

    // Phone: one day at a time, nothing scrolls sideways.
    await page.setViewportSize({ width: 360, height: 740 });
    await expect(table).toBeHidden();
    const tuesday = page.getByRole("region", { name: "Tuesday" });
    await expect(tuesday).toContainText("English");
    await expect(tuesday).toContainText("08:40–09:20");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.setViewportSize({ width: 1440, height: 900 });

    // An archived year's class: read only, no form.
    await openTimetable(page, "Old");
    await expect(page.locator("main header")).toContainText("Archived");
    await expect(page.locator("#add-lesson")).toHaveCount(0);
  });

  test("another school's admin or a teacher cannot open the editor", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop" || !northUrl, "needs the class from the first test");
    await login(page, "bravo.localhost", "teacher.bravo");
    const res = await page.goto(at("bravo.localhost", northUrl));
    expect(res?.status()).toBe(404);
    await expect(page.getByText("Grade 6 North")).toHaveCount(0);

    await page.context().clearCookies();
    await login(page, GOLF, "teacher.golf");
    await expect(page).toHaveURL(/\/dashboard$/);
    const own = await page.goto(at(GOLF, northUrl));
    expect(own?.status()).toBe(404);
  });
});
