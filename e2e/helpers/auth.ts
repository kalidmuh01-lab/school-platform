import { expect, type Page } from "@playwright/test";
import { totp } from "./totp";

export const port = Number(process.env.PORT ?? 3000);
export const at = (host: string, path = "/") => `http://${host}:${port}${path}`;

export async function login(page: Page, host: string, user: string, password = "Fake-password-123") {
  await page.goto(at(host, "/login"));
  await page.getByLabel(/^Email|^Barua pepe/).fill(`${user}@example.test`);
  await page.getByLabel(/^Password|^Nenosiri/).fill(password);
  await page.getByRole("button", { name: /^Sign in$|^Ingia$/ }).click();
}

/** Signs in an admin who has never enrolled MFA, enrolls a TOTP factor and verifies it. */
export async function loginAdminWithNewMfa(page: Page, host: string, user: string) {
  await login(page, host, user);
  await expect(page).toHaveURL(/\/mfa$/);
  const secret = (await page.getByTestId("totp-secret").textContent())!.trim();
  await page.getByLabel(/6-digit code|tarakimu 6/).fill(totp(secret));
  await page.getByRole("button", { name: /^Verify$|^Thibitisha$/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}
