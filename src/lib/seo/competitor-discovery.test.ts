import { describe, expect, it } from "vitest";
import { extractDomains, isGiantDomain, rankCitedDomains, registrableDomain } from "./competitor-discovery";

describe("registrableDomain", () => {
  it("strips subdomains, keeping two-part country endings", () => {
    expect(registrableDomain("www.blog.acme.com")).toBe("acme.com");
    expect(registrableDomain("shop.acme.co.uk")).toBe("acme.co.uk");
    expect(registrableDomain("acme.com.pk")).toBe("acme.com.pk");
  });
});

describe("isGiantDomain", () => {
  it("recognizes giants in any country", () => {
    expect(isGiantDomain("en.wikipedia.org")).toBe(true);
    expect(isGiantDomain("amazon.co.uk")).toBe(true);
    expect(isGiantDomain("acmecakes.com")).toBe(false);
  });
});

describe("rankCitedDomains", () => {
  it("counts citations per domain, ranks by how many questions cite it, and skips you and giants", () => {
    const ranked = rankCitedDomains(
      [
        { promptId: "p1", citedUrls: ["https://rival.com/a", "https://rival.com/b", "https://www.example.com/x", "https://youtube.com/w"] },
        { promptId: "p2", citedUrls: ["https://blog.other.com/post", "https://rival.com/c"] },
        { promptId: "p3", citedUrls: ["https://other.com/", "not a url"] },
      ],
      "example.com",
    );
    expect(ranked).toEqual([
      { domain: "rival.com", citations: 3, prompts: 2, source: "ai_citations" },
      { domain: "other.com", citations: 2, prompts: 2, source: "ai_citations" },
    ]);
  });
});

describe("extractDomains", () => {
  it("finds addresses in prose and ignores file names", () => {
    expect(extractDomains("Try Rival.com, https://www.shop.other.co.uk/cakes or see index.html.")).toEqual([
      "rival.com",
      "other.co.uk",
    ]);
  });
});
