import { describe, expect, it } from "vitest";
import { classifyQuery, expectedCtr, findOpportunities, type SearchRow } from "./opportunities";

const row = (overrides: Partial<SearchRow>): SearchRow => ({ query: "q", clicks: 0, impressions: 0, ctr: 0, position: 1, ...overrides });

describe("expectedCtr", () => {
  it("falls with position and floors at 1% past page 1", () => {
    expect(expectedCtr(1)).toBeGreaterThan(expectedCtr(2));
    expect(expectedCtr(0.4)).toBe(expectedCtr(1));
    expect(expectedCtr(25)).toBe(0.01);
  });
});

describe("classifyQuery", () => {
  it("marks positions 4-20 with enough impressions as quick wins", () => {
    expect(classifyQuery(row({ position: 8, impressions: 200 }))).toBe("quick-win");
    expect(classifyQuery(row({ position: 8, impressions: 10 }))).toBeNull();
    expect(classifyQuery(row({ position: 25, impressions: 500 }))).toBeNull();
  });

  it("marks top-3 results with very few clicks as low CTR", () => {
    expect(classifyQuery(row({ position: 2, impressions: 1000, ctr: 0.02 }))).toBe("low-ctr");
    expect(classifyQuery(row({ position: 2, impressions: 1000, ctr: 0.15 }))).toBeNull();
  });
});

describe("findOpportunities", () => {
  it("sorts by potential extra clicks and respects the limit", () => {
    const rows = [
      row({ query: "small", position: 6, impressions: 100, clicks: 1 }),
      row({ query: "big", position: 5, impressions: 5000, clicks: 50 }),
      row({ query: "fine", position: 1, impressions: 1000, clicks: 300, ctr: 0.3 }),
    ];
    const found = findOpportunities(rows, 1);
    expect(found.map((o) => o.query)).toEqual(["big"]);
    expect(found[0]?.potentialClicks).toBeGreaterThan(0);
  });
});
