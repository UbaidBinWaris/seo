import { describe, expect, it } from "vitest";
import { addDuplicateIssues, analyzeHtml, collectSchemaTypes, extractMainContent, pageIssues, type AuditIssue, type PageAnalysis } from "./html";

const words = (n: number): string => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");

const GOOD_PAGE = `<!doctype html>
<html lang="en">
<head>
  <title>Custom Wedding Cakes in Austin | Sweet Layers</title>
  <meta name="description" content="Hand-made wedding cakes in Austin, designed with you from the first tasting to delivery. Book a free tasting and see the options.">
  <link rel="canonical" href="https://example.com/wedding-cakes">
  <meta property="og:title" content="Wedding cakes">
  <script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Bakery"},{"@type":["WebPage","FAQPage"]}]}</script>
</head>
<body>
  <nav><a href="/about">About</a></nav>
  <main>
    <h1>Custom wedding cakes</h1>
    <h2>How much does a wedding cake cost?</h2>
    <p>${words(320)}</p>
    <img src="a.jpg" alt="Three-tier cake">
    <a href="mailto:hi@example.com">Mail</a>
    <a href="https://example.com/pricing#top">Pricing</a>
  </main>
  <script>console.log("not content words")</script>
</body>
</html>`;

function analysis(overrides: Partial<PageAnalysis> = {}): PageAnalysis {
  return { ...analyzeHtml(GOOD_PAGE, "https://example.com/wedding-cakes"), ...overrides };
}

const codes = (issues: AuditIssue[]): string[] => issues.map((i) => i.code);

describe("collectSchemaTypes", () => {
  it("finds types inside @graph, arrays and nested objects", () => {
    const types = collectSchemaTypes({ "@graph": [{ "@type": "Organization", founder: { "@type": "Person" } }, { "@type": ["A", "B"] }] });
    expect([...types].sort()).toEqual(["A", "B", "Organization", "Person"]);
  });

  it("ignores non-object input", () => {
    expect(collectSchemaTypes("nope").size).toBe(0);
    expect(collectSchemaTypes(null).size).toBe(0);
  });
});

describe("analyzeHtml", () => {
  const page = analyzeHtml(GOOD_PAGE, "https://example.com/wedding-cakes");

  it("reads the head tags", () => {
    expect(page.title).toBe("Custom Wedding Cakes in Austin | Sweet Layers");
    expect(page.canonical).toBe("https://example.com/wedding-cakes");
    expect(page.lang).toBe("en");
    expect(page.hasOpenGraph).toBe(true);
    expect(page.noindex).toBe(false);
  });

  it("reads headings, question headings and schema types", () => {
    expect(page.h1).toBe("Custom wedding cakes");
    expect(page.h1Count).toBe(1);
    expect(page.questionHeadings).toBe(1);
    expect(page.schemaTypes.sort()).toEqual(["Bakery", "FAQPage", "WebPage"]);
    expect(page.invalidJsonLd).toBe(0);
  });

  it("keeps only http(s) links, resolved and without the #fragment", () => {
    expect(page.links).toEqual(["https://example.com/about", "https://example.com/pricing"]);
  });

  it("doesn't count script text as words", () => {
    expect(page.wordCount).toBeGreaterThanOrEqual(320);
    expect(page.wordCount).toBeLessThan(340);
  });

  it("counts broken JSON-LD and images without alt", () => {
    const broken = analyzeHtml('<html><body><script type="application/ld+json">{oops</script><img src="x.png"></body></html>', "https://example.com/");
    expect(broken.invalidJsonLd).toBe(1);
    expect(broken.imagesMissingAlt).toBe(1);
  });

  it("detects noindex", () => {
    expect(analyzeHtml('<meta name="robots" content="NOINDEX, follow">', "https://example.com/").noindex).toBe(true);
  });
});

describe("pageIssues", () => {
  it("reports nothing for a well-built page", () => {
    expect(pageIssues(analysis(), 200)).toEqual([]);
  });

  it("reports unreachable and HTTP error pages without other checks", () => {
    expect(codes(pageIssues(null, 0))).toEqual(["unreachable"]);
    expect(codes(pageIssues(analysis(), 404))).toEqual(["http-error"]);
  });

  it("flags missing basics as errors", () => {
    const found = codes(pageIssues(analysis({ title: null, h1Count: 0 }), 200));
    expect(found).toContain("title-missing");
    expect(found).toContain("h1-missing");
  });

  it("flags AEO gaps: no structured data and no question headings", () => {
    const found = codes(pageIssues(analysis({ schemaTypes: [], questionHeadings: 0 }), 200));
    expect(found).toEqual(expect.arrayContaining(["schema-missing", "no-question-headings"]));
  });

  it("prefers the broken JSON-LD error over the missing-schema warning", () => {
    const found = codes(pageIssues(analysis({ schemaTypes: [], invalidJsonLd: 1 }), 200));
    expect(found).toContain("jsonld-invalid");
    expect(found).not.toContain("schema-missing");
  });

  it("checks title length both ways", () => {
    expect(codes(pageIssues(analysis({ title: "x".repeat(61) }), 200))).toContain("title-long");
    expect(codes(pageIssues(analysis({ title: "Short" }), 200))).toContain("title-short");
  });
});

describe("addDuplicateIssues", () => {
  it("warns on pages sharing a title or description, not on unique ones", () => {
    const pages = [
      { title: "Home", metaDescription: "Same", issues: [] as AuditIssue[] },
      { title: "Home", metaDescription: "Other", issues: [] as AuditIssue[] },
      { title: "About", metaDescription: "Same", issues: [] as AuditIssue[] },
      { title: null, metaDescription: null, issues: [] as AuditIssue[] },
    ];
    addDuplicateIssues(pages);
    expect(codes(pages[0]?.issues ?? [])).toEqual(["title-duplicate", "meta-duplicate"]);
    expect(codes(pages[1]?.issues ?? [])).toEqual(["title-duplicate"]);
    expect(codes(pages[2]?.issues ?? [])).toEqual(["meta-duplicate"]);
    expect(pages[3]?.issues).toEqual([]);
  });
});

describe("extractMainContent", () => {
  it("returns main content as light Markdown, skipping nav and scripts", () => {
    const { title, text } = extractMainContent(GOOD_PAGE);
    expect(title).toBe("Custom Wedding Cakes in Austin | Sweet Layers");
    expect(text.startsWith("# Custom wedding cakes\n\n## How much does a wedding cake cost?")).toBe(true);
    expect(text).not.toContain("About");
    expect(text).not.toContain("console.log");
  });

  it("falls back to the body and respects the length cap", () => {
    const { text } = extractMainContent(`<body><p>${words(50)}</p><ul><li>One</li></ul></body>`, 20);
    expect(text).toHaveLength(20);
  });
});
