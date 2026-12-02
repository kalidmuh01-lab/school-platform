import { describe, expect, it } from "vitest";
import en from "@/i18n/en.json";
import sw from "@/i18n/sw.json";
import { keyPaths } from "@/i18n";

describe("translation files", () => {
  it("English and Swahili have exactly the same keys", () => {
    expect(keyPaths(sw).sort()).toEqual(keyPaths(en).sort());
  });

  it("no translation is empty", () => {
    for (const dict of [en, sw]) {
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
