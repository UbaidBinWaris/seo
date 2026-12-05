import * as cheerio from "cheerio";
import { z } from "zod";

export const AuditIssueSchema = z.object({
  code: z.string(),
  severity: z.enum(["error", "warning", "info"]),
  message: z.string(),
});
export type AuditSeverity = z.infer<typeof AuditIssueSchema>["severity"];
export type AuditIssue = z.infer<typeof AuditIssueSchema>;

/** Reads AuditPage.issues (stored as JSON) back into typed issues; unreadable rows count as none. */
export function readIssues(value: unknown): AuditIssue[] {
  const parsed = z.array(AuditIssueSchema).safeParse(value);
  return parsed.success ? parsed.data : [];
}

export function countBySeverity(issues: readonly AuditIssue[]): Record<AuditSeverity, number> {
  const counts: Record<AuditSeverity, number> = { error: 0, warning: 0, info: 0 };
  for (const issue of issues) counts[issue.severity] += 1;
  return counts;
}

export type PageAnalysis = {
  title: string | null;
  metaDescription: string | null;
  h1: string | null;
  h1Count: number;
  /** H2/H3 headings phrased as questions: the shape answer engines lift. */
  questionHeadings: number;
  wordCount: number;
  canonical: string | null;
  noindex: boolean;
  lang: string | null;
  schemaTypes: string[];
  invalidJsonLd: number;
  imagesMissingAlt: number;
  hasOpenGraph: boolean;
  links: string[];
};

const NON_CONTENT = "script, style, noscript, template, svg, iframe";

function clean(text: string | null | undefined): string | null {
  const value = text?.replace(/\s+/g, " ").trim();
  return value || null;
}

/** Collects every schema.org @type in a JSON-LD document (handles @graph, arrays and nesting). */
export function collectSchemaTypes(node: unknown, out: Set<string> = new Set(), depth = 0): Set<string> {
  if (depth > 10 || node === null || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const entry of node) collectSchemaTypes(entry, out, depth + 1);
    return out;
  }
  const record = node as Record<string, unknown>;
  const type = record["@type"];
  if (typeof type === "string") out.add(type);
  else if (Array.isArray(type)) for (const t of type) if (typeof t === "string") out.add(t);
  for (const [key, value] of Object.entries(record)) {
    if (key !== "@type") collectSchemaTypes(value, out, depth + 1);
  }
  return out;
}

export function analyzeHtml(html: string, pageUrl: string): PageAnalysis {
  const $ = cheerio.load(html);

  const schemaTypes = new Set<string>();
  let invalidJsonLd = 0;
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      collectSchemaTypes(JSON.parse($(el).text()), schemaTypes);
    } catch {
      invalidJsonLd += 1;
    }
  });

  const links: string[] = [];
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (!href) return;
    try {
      const url = new URL(href, pageUrl);
      if (url.protocol !== "http:" && url.protocol !== "https:") return;
      url.hash = "";
      links.push(url.href);
    } catch {
      // Malformed hrefs can't be crawled; nothing to record.
    }
  });

  const questionHeadings = $("h2, h3")
    .map((_, el) => $(el).text().trim())
    .get()
    .filter((text) => text.endsWith("?")).length;

  const robots = ($('meta[name="robots"]').attr("content") ?? "").toLowerCase();
  const h1s = $("h1");

  const analysis: Omit<PageAnalysis, "wordCount"> = {
    title: clean($("title").first().text()),
    metaDescription: clean($('meta[name="description"]').attr("content")),
    h1: clean(h1s.first().text()),
    h1Count: h1s.length,
    questionHeadings,
    canonical: clean($('link[rel="canonical"]').attr("href")),
    noindex: robots.includes("noindex"),
    lang: clean($("html").attr("lang")),
    schemaTypes: [...schemaTypes],
    invalidJsonLd,
    imagesMissingAlt: $("img:not([alt])").length,
    hasOpenGraph: $('meta[property="og:title"]').length > 0,
    links,
  };

  $(NON_CONTENT).remove();
  const wordCount = $("body").text().split(/\s+/).filter(Boolean).length;
  return { ...analysis, wordCount };
}

type Check = (page: PageAnalysis) => AuditIssue | AuditIssue[] | null;

const issue = (code: string, severity: AuditSeverity, message: string): AuditIssue => ({ code, severity, message });

const checkIndexing: Check = (p) =>
  p.noindex ? issue("noindex", "warning", "Set to noindex: Google won't show this page. Fine for private pages, bad for ones you want found.") : null;

const checkTitle: Check = (p) => {
  if (!p.title) return issue("title-missing", "error", "No <title>. Google needs it to show your page in results.");
  if (p.title.length > 60) return issue("title-long", "warning", `Title is ${p.title.length} characters; Google usually cuts it off around 60.`);
  if (p.title.length < 20) return issue("title-short", "warning", `Title is only ${p.title.length} characters; describe the page and its main keyword.`);
  return null;
};

const checkMetaDescription: Check = (p) => {
  if (!p.metaDescription) return issue("meta-missing", "warning", "No meta description. Google will guess a snippet, often a poor one.");
  if (p.metaDescription.length > 160) return issue("meta-long", "warning", `Meta description is ${p.metaDescription.length} characters; aim for 140-155.`);
  if (p.metaDescription.length < 70) return issue("meta-short", "info", "Meta description is short; use it to give people a reason to click.");
  return null;
};

const checkHeadings: Check = (p) => {
  if (p.h1Count === 0) return issue("h1-missing", "error", "No H1 heading. Each page needs one main heading stating its topic.");
  if (p.h1Count > 1) return issue("h1-multiple", "warning", `${p.h1Count} H1 headings. Use exactly one.`);
  return null;
};

const checkContent: Check = (p) => [
  ...(p.wordCount < 300 ? [issue("thin-content", "warning", `Only ${p.wordCount} words. Thin pages rarely rank or get quoted by AI.`)] : []),
  ...(p.canonical ? [] : [issue("canonical-missing", "warning", "No canonical link. It tells Google which URL is the original.")]),
  ...(p.imagesMissingAlt > 0 ? [issue("img-alt", "warning", `${p.imagesMissingAlt} image(s) without alt text.`)] : []),
];

/** Answer engines and AI assistants lean on structured data and question-shaped sections. */
const checkAnswerReadiness: Check = (p) => {
  const found: AuditIssue[] = [];
  if (p.invalidJsonLd > 0) {
    found.push(issue("jsonld-invalid", "error", "Structured data (JSON-LD) on this page is broken JSON, so search engines ignore it."));
  } else if (p.schemaTypes.length === 0) {
    found.push(issue("schema-missing", "warning", "No structured data. Answer engines and AI assistants use it to understand what the page is about."));
  }
  if (p.questionHeadings === 0 && p.wordCount >= 300) {
    found.push(issue("no-question-headings", "info", "No headings phrased as questions. Question headings with direct answers help you win answer boxes and AI citations."));
  }
  return found;
};

const checkBasics: Check = (p) => [
  ...(p.lang ? [] : [issue("lang-missing", "info", "No lang attribute on <html>.")]),
  ...(p.hasOpenGraph ? [] : [issue("og-missing", "info", "No Open Graph tags; shared links will look plain on social media.")]),
];

const PAGE_CHECKS: Check[] = [checkIndexing, checkTitle, checkMetaDescription, checkHeadings, checkContent, checkAnswerReadiness, checkBasics];

/** Per-page SEO + AEO/GEO checks. Plain-language messages written for non-experts. */
export function pageIssues(page: PageAnalysis | null, statusCode: number): AuditIssue[] {
  if (statusCode === 0) return [issue("unreachable", "error", "The page didn't respond.")];
  if (statusCode >= 400) return [issue("http-error", "error", `The page returns HTTP ${statusCode}, so it can't rank.`)];
  if (!page) return [];
  return PAGE_CHECKS.flatMap((check) => check(page) ?? []);
}

/** Adds cross-page duplicate title / description warnings (needs every page of the crawl). */
export function addDuplicateIssues<T extends { title: string | null; metaDescription: string | null; issues: AuditIssue[] }>(
  pages: T[],
): T[] {
  const count = (values: (string | null)[]): Map<string, number> => {
    const counts = new Map<string, number>();
    for (const value of values) if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
    return counts;
  };
  const titles = count(pages.map((p) => p.title));
  const descriptions = count(pages.map((p) => p.metaDescription));

  for (const page of pages) {
    const sameTitle = page.title ? (titles.get(page.title) ?? 0) : 0;
    const sameDescription = page.metaDescription ? (descriptions.get(page.metaDescription) ?? 0) : 0;
    if (sameTitle > 1) {
      page.issues.push({ code: "title-duplicate", severity: "warning", message: `Same title as ${sameTitle - 1} other page(s). Each page needs its own.` });
    }
    if (sameDescription > 1) {
      page.issues.push({ code: "meta-duplicate", severity: "warning", message: `Same meta description as ${sameDescription - 1} other page(s).` });
    }
  }
  return pages;
}

/** Main readable content as light Markdown, for feeding a page to the rewriter. */
export function extractMainContent(html: string, maxChars = 15_000): { title: string | null; text: string } {
  const $ = cheerio.load(html);
  const title = clean($("title").first().text());
  $(`${NON_CONTENT}, nav, header, footer, aside, form`).remove();

  let root = $("main").first();
  if (root.length === 0) root = $("article").first();
  if (root.length === 0) root = $("body");

  const lines: string[] = [];
  root.find("h1, h2, h3, h4, h5, h6, p, li, blockquote, td").each((_, el) => {
    const node = $(el);
    if (node.parents("p, li, blockquote, td").length > 0) return; // already captured by its parent
    const text = clean(node.text());
    if (!text) return;
    const tag = (node.prop("tagName") ?? "").toLowerCase();
    if (/^h[1-6]$/.test(tag)) lines.push(`${"#".repeat(Number(tag[1]))} ${text}`);
    else if (tag === "li") lines.push(`- ${text}`);
    else if (tag === "blockquote") lines.push(`> ${text}`);
    else lines.push(text);
  });

  const text = lines.length > 0 ? lines.join("\n\n") : (clean(root.text()) ?? "");
  return { title, text: text.slice(0, maxChars) };
}
