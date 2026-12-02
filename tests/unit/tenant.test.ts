import { describe, expect, it } from "vitest";
import { decodeTenant, encodeTenant, type Tenant } from "@/lib/tenant";

describe("tenant header", () => {
  it("round-trips non-ASCII school names", () => {
    const t: Tenant = { kind: "school", schoolId: "x", slug: "s", name: "Shule ya Msingi – Ñ", logoPath: null, locale: "sw", status: "active" };
    expect(decodeTenant(encodeTenant(t))).toEqual(t);
  });
  it("falls back to unknown for missing or broken values", () => {
    expect(decodeTenant(null)).toEqual({ kind: "unknown" });
    expect(decodeTenant("%E0%A4%A")).toEqual({ kind: "unknown" });
    expect(decodeTenant("null")).toEqual({ kind: "unknown" });
  });
});
