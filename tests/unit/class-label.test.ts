import { describe, expect, it } from "vitest";
import { classLabel } from "@/lib/class-label";

describe("classLabel", () => {
  it("puts the grade level before the stream", () => {
    expect(classLabel("East", { name: "Grade 4" })).toBe("Grade 4 East");
    expect(classLabel("East", [{ name: "Grade 4" }])).toBe("Grade 4 East");
  });
  it("falls back to the stream when there is no grade level", () => {
    expect(classLabel("East", null)).toBe("East");
    expect(classLabel("East", [])).toBe("East");
    expect(classLabel("East")).toBe("East");
  });
});
