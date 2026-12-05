import { describe, expect, it } from "vitest";
import { isCrawlableUrl, parseSitemap } from "./crawler";

describe("parseSitemap", () => {
  it("reads page URLs from a urlset, including CDATA and &amp;", () => {
    const xml = `<?xml version="1.0"?><urlset>
      <url><loc>https://example.com/</loc></url>
      <url><loc><![CDATA[https://example.com/a?x=1&amp;y=2]]></loc></url>
    </urlset>`;
    expect(parseSitemap(xml)).toEqual({ pages: ["https://example.com/", "https://example.com/a?x=1&y=2"], sitemaps: [] });
  });

  it("returns child sitemaps from a sitemap index", () => {
    const xml = `<sitemapindex><sitemap><loc>https://example.com/post-sitemap.xml</loc></sitemap></sitemapindex>`;
    expect(parseSitemap(xml)).toEqual({ pages: [], sitemaps: ["https://example.com/post-sitemap.xml"] });
  });
});

describe("isCrawlableUrl", () => {
  it("accepts pages on the same site, with or without www", () => {
    expect(isCrawlableUrl("https://example.com/about", "example.com")).toBe(true);
    expect(isCrawlableUrl("https://www.example.com/about", "example.com")).toBe(true);
  });

  it("rejects other hosts, subdomains, query strings, files and non-http", () => {
    expect(isCrawlableUrl("https://other.com/", "example.com")).toBe(false);
    expect(isCrawlableUrl("https://shop.example.com/", "example.com")).toBe(false);
    expect(isCrawlableUrl("https://example.com/?page=2", "example.com")).toBe(false);
    expect(isCrawlableUrl("https://example.com/menu.pdf", "example.com")).toBe(false);
    expect(isCrawlableUrl("mailto:hi@example.com", "example.com")).toBe(false);
    expect(isCrawlableUrl("not a url", "example.com")).toBe(false);
  });
});
