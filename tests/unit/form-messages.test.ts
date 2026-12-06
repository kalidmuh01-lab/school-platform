import { describe, expect, it } from "vitest";
import { formErrorText } from "@/components/FormMessages";
import en from "@/i18n/en.json";
import so from "@/i18n/so.json";

const v = (o: Partial<ValidityState>) => ({ valueMissing: false, typeMismatch: false, tooShort: false, tooLong: false, ...o }) as ValidityState;

describe("formErrorText (own messages instead of browser defaults)", () => {
  it("required text, checkbox and select variants", () => {
    expect(formErrorText({ type: "text", validity: v({ valueMissing: true }) }, en.formErrors)).toBe(en.formErrors.required);
    expect(formErrorText({ type: "checkbox", validity: v({ valueMissing: true }) }, so.formErrors)).toBe(so.formErrors.check);
    expect(formErrorText({ type: "select-one", validity: v({ valueMissing: true }) }, en.formErrors)).toBe(en.formErrors.choose);
  });
  it("email and length messages fill in the numbers", () => {
    expect(formErrorText({ type: "email", validity: v({ typeMismatch: true }) }, en.formErrors)).toBe(en.formErrors.email);
    expect(formErrorText({ type: "password", minLength: 10, validity: v({ tooShort: true }) }, en.formErrors)).toContain("10");
    expect(formErrorText({ type: "text", maxLength: 200, validity: v({ tooLong: true }) }, so.formErrors)).toContain("200");
  });
  it("anything else gets the general text", () => {
    expect(formErrorText({ type: "number", validity: v({ rangeUnderflow: true }) }, en.formErrors)).toBe(en.formErrors.invalid);
  });
});
