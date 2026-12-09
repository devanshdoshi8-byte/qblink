import { describe, it, expect } from "vitest";
import {
  computeCalmFlowEtaWindow,
  formatDisplayCode,
  generateCalmFlowPassCode,
} from "@/lib/calmFlow";

describe("CalmFlow Mode helpers", () => {
  it("generates uppercase pass codes excluding ambiguous characters (0, O, 1, I, L)", () => {
    for (let i = 0; i < 100; i++) {
      const code = generateCalmFlowPassCode();
      expect(code).toMatch(/^[A-Z][2-9]+$/);
      expect(code).not.toMatch(/[0O1IL]/);
    }
  });

  it("falls back safely to #token_number when pass_code is null", () => {
    expect(formatDisplayCode({ pass_code: "k4", token_number: 12 })).toBe("K4");
    expect(formatDisplayCode({ pass_code: null, token_number: 12 })).toBe("#12");
    expect(formatDisplayCode({ token_number: 7 })).toBe("#7");
  });

  it("enforces monotonic ETA window when emergencyActive is false, and allows widening when true", () => {
    const normal = computeCalmFlowEtaWindow({
      aheadEffectiveCount: 3,
      avgServiceMins: 10,
      lowestShownMin: 15,
      emergencyActive: false,
    });
    expect(normal.minMins).toBe(15);
    expect(normal.label).toBe("~15–20 min");

    const emergency = computeCalmFlowEtaWindow({
      aheadEffectiveCount: 3,
      avgServiceMins: 10,
      lowestShownMin: 15,
      emergencyActive: true,
    });
    expect(emergency.minMins).toBe(35);
    expect(emergency.label).toBe("~35–40 min");
  });
});
