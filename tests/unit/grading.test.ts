import { describe, expect, it } from "vitest";
import { levelForScore, type Level } from "@/lib/grading";

const L = (code: string, min: number | null, order: number): Level =>
  ({ id: code, code, label_en: code, label_sw: code, sort_order: order, min_score: min });
const cbc = [L("EE", 80, 1), L("ME", 60, 2), L("AE", 40, 3), L("BE", 0, 4)];

describe("levelForScore", () => {
  it("picks the level from the score", () => {
    expect(levelForScore(cbc, 85)?.code).toBe("EE");
    expect(levelForScore(cbc, 80)?.code).toBe("EE");
    expect(levelForScore(cbc, 79.5)?.code).toBe("ME");
    expect(levelForScore(cbc, 40)?.code).toBe("AE");
    expect(levelForScore(cbc, 0)?.code).toBe("BE");
  });
  it("returns null when no level has a lowest score", () => {
    expect(levelForScore([L("A", null, 1)], 90)).toBeNull();
    expect(levelForScore([L("A", 50, 1)], 20)).toBeNull();
  });
  it("does not depend on the order of the levels", () => {
    expect(levelForScore([...cbc].reverse(), 65)?.code).toBe("ME");
  });
});
