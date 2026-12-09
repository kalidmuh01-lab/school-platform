import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { at } from "./helpers/auth";

// While the WhatsApp chat is closed, the floating logo opens a "coming soon" note in Darilmi's colours.
for (const [lang, soon, label] of [
  ["en", "WhatsApp chat is coming soon", "Chat on WhatsApp"],
  ["so", "Wada-sheekaysiga WhatsApp dhowaan", "Nagala soo xiriir WhatsApp"],
] as const) {
  test(`the WhatsApp note uses the brand colours and offers e-mail (${lang})`, async ({ page, context }) => {
    await context.addCookies([{ name: "darilmi_lang", value: lang, url: at("localhost") }]);
    await page.goto(at("localhost"));
    const note = page.getByTestId("whatsapp-note");
    await expect(note).toBeHidden();
    await page.getByLabel(label).click();
    await expect(note).toBeVisible();
    await expect(note).toBeInViewport({ ratio: 1 });
    await expect(note).toContainText(soon);
    await expect(note.getByRole("link")).toHaveAttribute("href", /^mailto:/);
    // Brand surface, not the old white box.
    expect(await note.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe("rgb(255, 255, 255)");
    const a11y = await new AxeBuilder({ page }).include('[data-testid="whatsapp-button"]').analyze();
    expect(a11y.violations).toEqual([]);
  });
}
