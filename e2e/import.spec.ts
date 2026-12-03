import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { at, login, loginAdminWithNewMfa } from "./helpers/auth";

// Import PR A (docs/spec-import.md). Charlie is an English school; admin2.charlie because students.spec enrolls MFA for admin.charlie.
const stamp = Date.now().toString(36).slice(-5).toUpperCase();
const csv = [
  "Adm,Given,Surname,DOB,Sex,school_id",
  `I${stamp}1,Amina,Import,2015-03-04,female,00000000-0000-0000-0000-000000000000`,
  `I${stamp}2,Juma,Import,,male,`,
  `I${stamp}3,=Bad,Import,04/03/2015,,`,
].join("\n");
const file = { name: "students.csv", mimeType: "text/csv", buffer: Buffer.from(csv) };

async function axe(page: Page) {
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
}

test("a teacher opening /import gets not found", async ({ page }) => {
  await login(page, "alpha.localhost", "teacher.multi");
  const res = await page.goto(at("alpha.localhost", "/import"));
  expect(res?.status()).toBe(404);
});

test.describe("admin import", () => {
  test.describe.configure({ retries: 0 });
  test("upload, fix a mapping, preview with one error row, confirm, then the same file updates", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "state-changing test runs once");
    await loginAdminWithNewMfa(page, "charlie.localhost", "admin2.charlie");
    await page.goto(at("charlie.localhost", "/import"));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Import students");
    await axe(page);

    await page.getByLabel("File (.csv or .xlsx)").setInputFiles(file);
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByText("Step 2 of 4")).toBeVisible();
    await axe(page);
    // "Adm" and "Surname" are guessed; "Given" is not a known header, so map it by hand.
    await expect(page.getByLabel("Admission number")).toHaveValue("0");
    await page.getByLabel("First name").selectOption({ label: "Given" });
    await page.getByRole("button", { name: "Check the file" }).click();

    await expect(page.getByTestId("preview-counts")).toHaveText("2 rows ready, 1 rows with errors");
    await expect(page.getByText("Row 4: date of birth must be YYYY-MM-DD")).toBeVisible();
    await axe(page);
    await page.getByRole("button", { name: "Import 2 students" }).click();
    await expect(page.getByTestId("result-counts")).toHaveText("2 new, 0 updated, 1 not imported");
    await axe(page);

    await page.goto(at("charlie.localhost", `/students?q=I${stamp}`));
    await expect(page.getByText(`I${stamp}1`)).toBeVisible();
    await expect(page.getByText(`I${stamp}2`)).toBeVisible();

    // The same file again: nothing new, two updated.
    await page.goto(at("charlie.localhost", "/import"));
    await page.getByLabel("File (.csv or .xlsx)").setInputFiles(file);
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("First name").selectOption({ label: "Given" });
    await page.getByRole("button", { name: "Check the file" }).click();
    await page.getByRole("button", { name: "Import 2 students" }).click();
    await expect(page.getByTestId("result-counts")).toHaveText("0 new, 2 updated, 1 not imported");
  });
});
