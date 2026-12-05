import { describe, expect, it } from "vitest";
import { analyzeSerpItems } from "./serp";

describe("analyzeSerpItems", () => {
  it("finds your first organic result and its rank", () => {
    const check = analyzeSerpItems(
      [
        { type: "organic", rank_group: 1, url: "https://other.com/a", domain: "other.com" },
        { type: "organic", rank_group: 2, url: "https://www.example.com/cakes", domain: "www.example.com" },
        { type: "organic", rank_group: 5, url: "https://example.com/second", domain: "example.com" },
      ],
      "example.com",
    );
    expect(check.position).toBe(2);
    expect(check.url).toBe("https://www.example.com/cakes");
  });

  it("detects an AI Overview that cites you through nested references", () => {
    const check = analyzeSerpItems(
      [{ type: "ai_overview", items: [{ references: [{ source: "x", url: "https://blog.example.com/guide" }] }] }],
      "example.com",
    );
    expect(check.hasAiOverview).toBe(true);
    expect(check.citedInAiOverview).toBe(true);
    expect(check.position).toBeNull();
  });

  it("detects a featured snippet owned by someone else", () => {
    const check = analyzeSerpItems([{ type: "featured_snippet", domain: "rival.com", url: "https://rival.com/" }], "example.com");
    expect(check.hasFeaturedSnippet).toBe(true);
    expect(check.ownsFeaturedSnippet).toBe(false);
  });

  it("doesn't match look-alike domains", () => {
    const check = analyzeSerpItems([{ type: "organic", rank_group: 1, url: "https://notexample.com/", domain: "notexample.com" }], "example.com");
    expect(check.position).toBeNull();
  });
});
