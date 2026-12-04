import { describe, expect, it } from "vitest";
import en from "@/i18n/en.json";
import so from "@/i18n/so.json";
import { keyPaths } from "@/i18n";

describe("translation files", () => {
  it("English and Somali have exactly the same keys", () => {
    expect(keyPaths(so).sort()).toEqual(keyPaths(en).sort());
  });

  it("no translation is empty", () => {
    for (const dict of [en, so]) {
      for (const p of keyPaths(dict)) {
        const value = p.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], dict);
        expect(String(value).trim(), p).not.toBe("");
      }
    }
  });

  it("keyPaths rejects arrays and non-string leaves", () => {
    expect(() => keyPaths({ a: [1] })).toThrow();
    expect(() => keyPaths({ a: 1 })).toThrow();
  });
});
