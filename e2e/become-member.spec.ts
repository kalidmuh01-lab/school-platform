import { expect, test } from "@playwright/test";
import { at } from "./helpers/auth";

// Fix 7: affiliate applications come in through the form (server) only, never straight through the API.
test("a visitor applies through the form and is thanked", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "state-changing test runs once");
  await page.goto(at("localhost", "/become-member"));
  await page.getByLabel("Full name").fill("Playwright Applicant");
  await page.getByLabel("Email", { exact: true }).fill(`apply.${Date.now()}@example.test`);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Send application" }).click();
  await expect(page.getByText("Thank you, we got your application")).toBeVisible();
});

test("the public API cannot submit an application directly", async ({ request }) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  test.skip(!url || !key, "needs the local Supabase settings");
  const res = await request.post(`${url}/rest/v1/rpc/submit_affiliate_application`, {
    headers: { apikey: key!, authorization: `Bearer ${key}`, "content-type": "application/json" },
    data: { p_full_name: "Direct Call", p_email: "direct@example.test", p_phone: null, p_region: null, p_pitch: null, p_locale: "en" },
  });
  expect(res.ok()).toBe(false);
  expect([401, 403, 404]).toContain(res.status());
});
