import { describe, expect, it } from "vitest";
import { buildExpansionQueries, mergeSuggestions, parseBingDate, parseSuggestResponse, summarizeImpressions } from "./keyword-data";

describe("buildExpansionQueries", () => {
  it("expands an English seed with letters, questions, and modifiers", () => {
    const queries = buildExpansionQueries("  Wedding   Cake ", "en");
    expect(queries[0]).toEqual({ query: "wedding cake", depth: 0 });
    expect(queries).toContainEqual({ query: "wedding cake a", depth: 1 });
    expect(queries).toContainEqual({ query: "wedding cake z", depth: 1 });
    expect(queries).toContainEqual({ query: "how wedding cake", depth: 1 });
    expect(queries).toContainEqual({ query: "wedding cake near me", depth: 1 });
    expect(queries).toHaveLength(1 + 26 + 5 + 5);
  });

  it("skips English modifiers and Latin letters where they don't fit", () => {
    expect(buildExpansionQueries("gâteau", "fr")).toHaveLength(1 + 26);
    expect(buildExpansionQueries("کیک", "ur")).toEqual([{ query: "کیک", depth: 0 }]);
    expect(buildExpansionQueries("   ", "en")).toEqual([]);
  });
});

describe("parseSuggestResponse", () => {
  it("reads Google's firefox format and DuckDuckGo's list format", () => {
    expect(parseSuggestResponse(["cake", ["Cake Recipe", "cake recipe", "cake shop"], [], { "google:x": 1 }])).toEqual([
      "cake recipe",
      "cake shop",
    ]);
    expect(parseSuggestResponse(["cake", ["cake pops"]])).toEqual(["cake pops"]);
  });

  it("rejects anything else", () => {
    expect(() => parseSuggestResponse({ suggestions: [] })).toThrow();
    expect(() => parseSuggestResponse("<html>")).toThrow();
  });
});

describe("mergeSuggestions", () => {
  it("dedupes, flags what Google suggests for the seed itself, and ranks those first", () => {
    const merged = mergeSuggestions(
      "cake",
      [
        { query: "cake", depth: 0, suggestions: ["cake recipe", "cake shop"] },
        { query: "cake s", depth: 1, suggestions: ["cake shop", "cake stand"] },
        { query: "cake r", depth: 1, suggestions: ["cake recipe"] },
      ],
      10,
    );
    expect(merged.map((s) => s.keyword)).toEqual(["cake recipe", "cake shop", "cake", "cake stand"]);
    expect(merged[1]).toEqual({ keyword: "cake shop", popular: true, hits: 2, bestRank: 0 });
    expect(merged.at(-1)?.popular).toBe(false);
  });

  it("respects the limit", () => {
    const merged = mergeSuggestions("cake", [{ query: "cake", depth: 0, suggestions: ["a1", "b2", "c3"] }], 2);
    expect(merged).toHaveLength(2);
  });
});

describe("parseBingDate", () => {
  it("reads both forms of the Microsoft JSON date", () => {
    expect(parseBingDate("/Date(1722470400000)/")).toBe(1722470400000);
    expect(parseBingDate("/Date(1316645995221-0700)/")).toBe(1316645995221);
    expect(parseBingDate("2024-08-01")).toBeNull();
  });
});

describe("summarizeImpressions", () => {
  const day = 24 * 60 * 60 * 1000;
  const weekly = (impressions: number[]): { date: number; impressions: number }[] =>
    impressions.map((value, i) => ({ date: i * 7 * day, impressions: value }));

  it("scales the last 28 days to a month and compares with the 28 days before", () => {
    const summary = summarizeImpressions(weekly([100, 100, 100, 100, 150, 150, 150, 150]));
    expect(summary.monthly).toBe(643); // 600 * 30 / 28
    expect(summary.trend).toBe(50);
  });

  it("has no trend without earlier data", () => {
    expect(summarizeImpressions(weekly([10, 20]))).toEqual({ monthly: 32, trend: null });
  });

  it("returns nulls for no data", () => {
    expect(summarizeImpressions([])).toEqual({ monthly: null, trend: null });
  });
});
