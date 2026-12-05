import { describe, expect, it } from "vitest";
import { findCannibalization, findDecliningPages } from "./insights";

const page = (url: string, clicks: number, position = 5, impressions = clicks * 20) => ({ page: url, clicks, impressions, position });

describe("findDecliningPages", () => {
  it("lists pages that lost a big share of clicks, biggest loss first", () => {
    const declining = findDecliningPages(
      [page("/a", 40, 8), page("/b", 95), page("/c", 3)],
      [page("/a", 100, 4), page("/b", 100), page("/c", 5), page("/gone", 30, 6)],
    );
    expect(declining).toEqual([
      { page: "/a", clicksBefore: 100, clicksNow: 40, change: -60, positionBefore: 4, positionNow: 8 },
      { page: "/gone", clicksBefore: 30, clicksNow: 0, change: -100, positionBefore: 6, positionNow: null },
    ]);
  });
});

describe("findCannibalization", () => {
  const row = (query: string, url: string, impressions: number, position = 10, clicks = 0) => ({ query, page: url, impressions, position, clicks });

  it("flags searches where several pages share Google's impressions", () => {
    const found = findCannibalization([
      row("wedding cakes", "https://x.com/cakes", 300, 9, 5),
      row("wedding cakes", "https://x.com/blog/cakes", 200, 14, 1),
      row("wedding cakes", "https://x.com/tiny", 10),
      row("cupcakes", "https://x.com/cupcakes", 500),
      row("cupcakes", "https://x.com/blog/cupcakes", 20),
    ]);
    expect(found).toHaveLength(1);
    expect(found[0]?.query).toBe("wedding cakes");
    expect(found[0]?.pages.map((p) => p.page)).toEqual(["https://x.com/cakes", "https://x.com/blog/cakes"]);
  });

  it("merges sitelink fragments of the same page instead of counting them twice", () => {
    const found = findCannibalization([
      row("menu", "https://x.com/menu", 100, 2),
      row("menu", "https://x.com/menu#cakes", 100, 4),
    ]);
    expect(found).toEqual([]);
  });

  it("ignores searches with too few impressions to judge", () => {
    expect(findCannibalization([row("rare", "/a", 5), row("rare", "/b", 5)])).toEqual([]);
  });
});
