import "server-only";
import type { Site } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { UserFacingError } from "@/lib/errors";
import { askWithWebSearch, generateStructured } from "@/lib/integrations/openai";
import { lookUpVolumes } from "@/lib/keyword-research";
import { LANGUAGES, marketFor, marketLabel } from "@/lib/markets";
import type { CompetitorKeyword, CompetitorScanResult, CompetitorSuggestion } from "@/lib/research";
import { extractDomains, isGiantDomain, rankCitedDomains } from "@/lib/seo/competitor-discovery";
import { crawl, discoverFromSitemaps, fetchText } from "@/lib/seo/crawler";
import { classifyIntent } from "@/lib/seo/intent";
import { normalizeKeyword } from "@/lib/seo/keyword-data";
import { parseRobots } from "@/lib/seo/robots";
import { addDays, hostMatchesDomain, truncate } from "@/lib/utils";

const SUGGESTION_LIMIT = 12;
/** Pages read per competitor: enough to see what they target, quick enough to wait for. */
export const SCAN_PAGE_LIMIT = 40;
const KEYWORD_LIMIT = 150;

/**
 * Who you compete with in AI answers: the sites ChatGPT cited for your AI-visibility questions over the
 * last 90 days. With too few of those, ChatGPT is asked directly (one web search, a few cents).
 */
export async function discoverCompetitors(site: Site): Promise<CompetitorSuggestion[]> {
  const checks = await db.aiCheck.findMany({
    where: { prompt: { siteId: site.id }, checkedAt: { gte: addDays(new Date(), -90) } },
    select: { promptId: true, citedUrls: true },
    orderBy: { checkedAt: "desc" },
    take: 3000,
  });
  const suggestions = rankCitedDomains(checks, site.domain, SUGGESTION_LIMIT);
  if (suggestions.length >= 3) return suggestions;

  const about = site.description ? ` What they do: ${site.description}` : "";
  const answer = await askWithWebSearch(
    `Which websites compete with ${site.brandName} (${site.domain}) for customers in ${marketLabel(site.country)}?${about} ` +
      "List up to 10 websites of real businesses offering the same products or services, as plain domain names, one per line. " +
      "Don't list marketplaces, directories, review sites, or social networks.",
    { country: site.country, operation: "competitor_discovery" },
  );
  const known = new Set(suggestions.map((s) => s.domain));
  for (const domain of extractDomains(answer.text)) {
    if (suggestions.length >= SUGGESTION_LIMIT) break;
    if (known.has(domain) || hostMatchesDomain(domain, site.domain) || isGiantDomain(domain)) continue;
    known.add(domain);
    suggestions.push({ domain, citations: 0, prompts: 0, source: "ai_search" });
  }
  return suggestions;
}

type PageSummary = { url: string; title: string | null; h1: string | null; description: string | null };

/** Up to SCAN_PAGE_LIMIT readable pages, starting from the sitemap (or the home page when there is none). */
async function readCompetitorPages(domain: string): Promise<PageSummary[]> {
  const origin = `https://${domain}`;
  const robots = await fetchText(`${origin}/robots.txt`);
  const listed = robots ? parseRobots(robots).sitemaps : [];
  const fromSitemaps = await discoverFromSitemaps(listed.length > 0 ? listed : [`${origin}/sitemap.xml`], domain, SCAN_PAGE_LIMIT);
  const pages: PageSummary[] = [];
  await crawl({
    startUrls: fromSitemaps.length > 0 ? fromSitemaps : [`${origin}/`],
    domain,
    limit: SCAN_PAGE_LIMIT,
    concurrency: 4,
    onPage: async ({ page, analysis }) => {
      if (page.statusCode !== 200 || !analysis || analysis.noindex) return;
      pages.push({ url: page.finalUrl, title: analysis.title, h1: analysis.h1, description: analysis.metaDescription });
    },
  });
  return pages;
}

const PageKeywordsSchema = z.object({
  pages: z.array(z.object({ url: z.string(), keywords: z.array(z.string()) })),
});

/**
 * What a competitor's pages target, without a paid ranking database: reads their pages, has the AI
 * name the searches each page is built for, then adds Bing search counts.
 */
export async function scanCompetitorSite(site: Site, domain: string): Promise<{ result: CompetitorScanResult; notes: string[] }> {
  const pages = await readCompetitorPages(domain);
  if (pages.length === 0) {
    throw new UserFacingError(`Couldn't read any pages on ${domain}. The site may be down or block automated visitors.`);
  }

  const language = LANGUAGES.find((l) => l.code === site.languageCode)?.label ?? "English";
  const { output } = await generateStructured({
    schema: PageKeywordsSchema,
    schemaName: "competitor_page_keywords",
    operation: "competitor_keywords",
    instructions:
      `You are an SEO analyst. For each web page, list the 1-3 Google searches it is built to rank for, written the way people in ${marketLabel(site.country)} type them: lowercase, 2-6 words, in ${language}. ` +
      "Stick to the page's own topic; don't invent services it doesn't offer. Give an empty list for pages with no search value (login, cart, legal, contact, tag or author archives). Copy each URL exactly.",
    input: pages
      .map((p) => [p.url, p.title, p.h1, p.description].filter(Boolean).map((part) => truncate(String(part), 160)).join(" | "))
      .join("\n"),
  });

  const firstUrl = new Map<string, string>();
  for (const page of output.pages) {
    for (const raw of page.keywords) {
      const keyword = normalizeKeyword(raw);
      if (keyword.length >= 2 && keyword.length <= 80 && !firstUrl.has(keyword)) firstUrl.set(keyword, page.url);
    }
  }
  const keywords = [...firstUrl.keys()].slice(0, KEYWORD_LIMIT);
  const lookup = await lookUpVolumes(keywords, marketFor(site));
  const theirName = [domain.split(".")[0] ?? ""];

  const rows: CompetitorKeyword[] = keywords.map((keyword) => {
    const volume = lookup.volumes.get(keyword);
    return {
      keyword,
      url: firstUrl.get(keyword) ?? `https://${domain}/`,
      searchVolume: volume?.monthly ?? null,
      trend: volume?.trend ?? null,
      intent: classifyIntent(keyword, theirName),
    };
  });
  return {
    result: { domain, pagesScanned: pages.length, keywords: rows },
    notes: lookup.error ? [`Bing search counts: ${lookup.error}`] : [],
  };
}
