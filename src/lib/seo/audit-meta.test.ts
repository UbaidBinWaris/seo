import { describe, expect, it } from "vitest";
import { rateMetric } from "./audit-meta";

describe("rateMetric", () => {
  it("uses Google's Core Web Vitals thresholds", () => {
    expect(rateMetric("lcpMs", 2400)).toBe("good");
    expect(rateMetric("lcpMs", 3000)).toBe("ok");
    expect(rateMetric("lcpMs", 4100)).toBe("poor");
    expect(rateMetric("cls", 0.1)).toBe("good");
    expect(rateMetric("cls", 0.3)).toBe("poor");
    expect(rateMetric("tbtMs", 500)).toBe("ok");
  });

  it("rates Lighthouse scores 90+ good, 50-89 needs work", () => {
    expect(rateMetric("score", 95)).toBe("good");
    expect(rateMetric("score", 50)).toBe("ok");
    expect(rateMetric("score", 49)).toBe("poor");
  });
});
