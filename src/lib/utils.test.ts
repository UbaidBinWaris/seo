import { describe, expect, it } from "vitest";
import { groupBy, isValidDomain, mapWithConcurrency, normalizeDomain, percentChange, splitList, truncate, urlBelongsToDomain } from "./utils";

describe("normalizeDomain", () => {
  it("strips protocol, www, path and case", () => {
    expect(normalizeDomain("https://www.Example.com/path?q=1")).toBe("example.com");
    expect(normalizeDomain("  shop.example.co.uk ")).toBe("shop.example.co.uk");
  });

  it("throws on input that isn't a host", () => {
    expect(() => normalizeDomain("http://")).toThrow();
  });
});

describe("isValidDomain", () => {
  it("needs a dot and valid labels", () => {
    expect(isValidDomain("example.com")).toBe(true);
    expect(isValidDomain("localhost")).toBe(false);
    expect(isValidDomain("-bad.com")).toBe(false);
  });
});

describe("urlBelongsToDomain", () => {
  it("accepts the domain and its subdomains, rejects look-alikes", () => {
    expect(urlBelongsToDomain("https://www.example.com/a", "example.com")).toBe(true);
    expect(urlBelongsToDomain("https://blog.example.com/a", "example.com")).toBe(true);
    expect(urlBelongsToDomain("https://example.com.evil.net/a", "example.com")).toBe(false);
    expect(urlBelongsToDomain("https://notexample.com/", "example.com")).toBe(false);
    expect(urlBelongsToDomain("garbage", "example.com")).toBe(false);
  });
});

describe("splitList", () => {
  it("splits on commas and newlines, dropping blanks and case-insensitive duplicates", () => {
    expect(splitList("Cakes, cupcakes,\n\nCAKES , ")).toEqual(["Cakes", "cupcakes"]);
  });
});

describe("percentChange", () => {
  it("returns null without a baseline", () => {
    expect(percentChange(10, 0)).toBeNull();
    expect(percentChange(15, 10)).toBe(50);
  });
});

describe("truncate", () => {
  it("adds an ellipsis only when needed", () => {
    expect(truncate("short", 10)).toBe("short");
    expect(truncate("a long sentence", 7)).toBe("a long…");
  });
});

describe("groupBy", () => {
  it("groups items by key, keeping order", () => {
    const groups = groupBy(["apple", "avocado", "banana"], (s) => s[0]);
    expect([...groups.entries()]).toEqual([
      ["a", ["apple", "avocado"]],
      ["b", ["banana"]],
    ]);
  });
});

describe("mapWithConcurrency", () => {
  it("keeps input order and never exceeds the limit", async () => {
    let active = 0;
    let peak = 0;
    const results = await mapWithConcurrency([30, 10, 20, 5], 2, async (ms, i) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, ms));
      active -= 1;
      return i;
    });
    expect(results).toEqual([0, 1, 2, 3]);
    expect(peak).toBe(2);
  });
});
