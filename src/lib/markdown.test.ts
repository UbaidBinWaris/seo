import { describe, expect, it } from "vitest";
import { buildDraftExports, findPlaceholders, isSafeHref, markdownToHtml } from "./markdown";

describe("markdownToHtml", () => {
  it("renders normal Markdown", () => {
    const html = markdownToHtml("## Price?\n\nFrom **$300**. [Book](https://example.com/book)");
    expect(html).toContain("<h2>Price?</h2>");
    expect(html).toContain("<strong>$300</strong>");
    expect(html).toContain('<a href="https://example.com/book">Book</a>');
  });

  it("escapes raw HTML instead of rendering it", () => {
    const html = markdownToHtml('Hello <script>alert(1)</script> <img src=x onerror="alert(1)">');
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
  });

  it("drops javascript: links but keeps their text", () => {
    const html = markdownToHtml("[click me](javascript:alert(1)) and ![x](javascript:alert(2))");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("click me");
  });
});

describe("isSafeHref", () => {
  it("allows web, mail and relative links only", () => {
    expect(isSafeHref("https://example.com")).toBe(true);
    expect(isSafeHref("mailto:hi@example.com")).toBe(true);
    expect(isSafeHref("/pricing")).toBe(true);
    expect(isSafeHref("#faq")).toBe(true);
    expect(isSafeHref("//evil.com")).toBe(false);
    expect(isSafeHref("data:text/html,hi")).toBe(false);
    expect(isSafeHref(" JavaScript:alert(1)")).toBe(false);
  });
});

describe("findPlaceholders", () => {
  it("lists [ADD: …] notes", () => {
    expect(findPlaceholders("We have served [ADD: number of couples] couples since [ADD: year].")).toEqual(["number of couples", "year"]);
  });
});

describe("buildDraftExports", () => {
  it("puts H1, body and FAQ together; the preview leaves the H1 out", () => {
    const out = buildDraftExports({ h1: "Wedding cakes", body: "Intro.", faq: [{ question: "Do you deliver?", answer: "Yes." }] });
    expect(out.markdown).toBe("# Wedding cakes\n\nIntro.\n\n## FAQ\n\n### Do you deliver?\n\nYes.");
    expect(out.html).toContain("<h1>Wedding cakes</h1>");
    expect(out.previewHtml).not.toContain("<h1>");
    expect(out.previewHtml).toContain("<h3>Do you deliver?</h3>");
  });
});
