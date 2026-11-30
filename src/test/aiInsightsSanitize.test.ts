import { describe, it, expect, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { sanitizeInsightText } from "@/components/AIInsights";

describe("sanitizeInsightText", () => {
  it("replaces 'average wait of 409 minutes' phrasing with active wait", () => {
    const raw =
      "System handled 21 requests with a 90% completion rate and a high average wait of 409 minutes. Peak activity occurs midday, specifically between 12:00 and 13:00.";
    const cleaned = sanitizeInsightText(raw, 6);
    expect(cleaned).not.toContain("409");
    expect(cleaned).toContain("an average wait of 6 minutes");
    expect(cleaned).toContain("between 12:00 and 13:00");
  });

  it("replaces '409-minute average wait time' phrasing with active wait", () => {
    const raw = "Most activity occurs midday with a significant 409-minute average wait time despite high service rates.";
    const cleaned = sanitizeInsightText(raw, 4);
    expect(cleaned).not.toContain("409");
    expect(cleaned).toContain("4-minute average wait time");
  });

  it("preserves normal waits <= 60 minutes", () => {
    const raw = "Average wait is 12 minutes across 18 served visitors.";
    expect(sanitizeInsightText(raw, 12)).toBe(raw);
  });
});
