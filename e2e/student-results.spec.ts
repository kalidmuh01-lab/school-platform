import { expect, test } from "@playwright/test";
import { at, login } from "./helpers/auth";

// UI-REVIEW-2 item 7: every level on a student's latest results has its own colour, as on the grades
// and report card pages (EE green, ME petrol, AE sand, BE clay), not only EE.
const COLOUR: Record<string, string> = { EE: "bg-green-50", ME: "bg-primary-tint", AE: "bg-amber-50", BE: "bg-red-50" };

test("latest results show each level in its own colour", async ({ page }) => {
  await login(page, "alpha.localhost", "teacher.multi");
  await page.goto(at("alpha.localhost", "/students"));
  const hrefs = await page.locator("main a[href^='/students/']").evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
  const seen = new Set<string>();
  // Seed levels depend on random student ids, so look until a level other than EE turns up.
  for (const href of hrefs) {
    if ([...seen].some((c) => c !== "EE")) break;
    await page.goto(at("alpha.localhost", href));
    const pills = page.getByRole("region", { name: "Latest results" }).locator("li > span:last-child");
    for (const pill of await pills.all()) {
      const code = (await pill.innerText()).trim();
      if (!(code in COLOUR)) continue;
      await expect(pill).toHaveClass(new RegExp(COLOUR[code]!));
      seen.add(code);
    }
  }
  expect([...seen].some((c) => c !== "EE")).toBe(true);
});
