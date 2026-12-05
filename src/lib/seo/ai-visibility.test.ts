import { describe, expect, it } from "vitest";
import { analyzeAiAnswer, mentions, summarizeVisibility } from "./ai-visibility";

describe("mentions", () => {
  it("matches whole words only, case-insensitively", () => {
    expect(mentions("Try Acme's cakes", "acme")).toBe(true);
    expect(mentions("Acmeville bakery", "Acme")).toBe(false);
    expect(mentions("Visit sweet-layers.com today", "sweet-layers.com")).toBe(true);
  });

  it("works with non-Latin brand names", () => {
    expect(mentions("أفضل مخبز هو حلويات الشام في المدينة", "حلويات الشام")).toBe(true);
  });

  it("ignores names shorter than 2 characters", () => {
    expect(mentions("a b c", "a")).toBe(false);
  });
});

describe("analyzeAiAnswer", () => {
  const base = {
    brandNames: ["Sweet Layers"],
    domain: "sweetlayers.com",
    competitorDomains: ["cakehouse.com", "ab.io"],
  };

  it("detects brand mentions, own citations and competitor mentions", () => {
    const result = analyzeAiAnswer({
      ...base,
      text: "Sweet Layers and Cakehouse are both popular.",
      citations: [{ url: "https://www.sweetlayers.com/menu" }, { url: "https://www.sweetlayers.com/menu" }, { url: "https://yelp.com/x" }],
    });
    expect(result.brandMentioned).toBe(true);
    expect(result.siteCited).toBe(true);
    expect(result.competitorsMentioned).toEqual(["cakehouse.com"]);
    expect(result.citedUrls).toHaveLength(2);
  });

  it("doesn't match short competitor labels inside prose", () => {
    const result = analyzeAiAnswer({ ...base, text: "Ab workouts are hard.", citations: [] });
    expect(result.competitorsMentioned).toEqual([]);
    expect(result.brandMentioned).toBe(false);
  });
});

describe("summarizeVisibility", () => {
  it("returns rates, or nulls when nothing was checked", () => {
    expect(summarizeVisibility([])).toEqual({ total: 0, mentionRate: null, citationRate: null });
    expect(
      summarizeVisibility([
        { brandMentioned: true, siteCited: false },
        { brandMentioned: false, siteCited: false },
      ]),
    ).toEqual({ total: 2, mentionRate: 0.5, citationRate: 0 });
  });
});
