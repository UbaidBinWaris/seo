import "server-only";
import { db } from "@/lib/db";
import { UserFacingError } from "@/lib/errors";
import { runPageSpeed, type PageSpeedResult } from "@/lib/integrations/pagespeed";
import { startJob } from "@/lib/jobs";
import { toErrorMessage } from "@/lib/result";
import type { AuditMeta } from "@/lib/seo/audit-meta";
import { crawl, discoverFromSitemaps, fetchPage, fetchText } from "@/lib/seo/crawler";
import { addDuplicateIssues, pageIssues, type AuditIssue } from "@/lib/seo/html";
import { AI_CRAWLERS, isFullyBlocked, parseRobots } from "@/lib/seo/robots";

export const AUDIT_PAGE_LIMIT = 50;

/** The URL the site actually answers on (https/www redirects resolved). */
async function resolveOrigin(domain: string): Promise<string> {
  for (const candidate of [`https://${domain}/`, `https://www.${domain}/`, `http://${domain}/`]) {
    const page = await fetchPage(candidate, 15_000);
    if (page.statusCode > 0 && page.statusCode < 500) return new URL(page.finalUrl).origin;
  }
  throw new UserFacingError(`Couldn't reach ${domain}. Check the domain in Settings.`);
}

export async function startAudit(siteId: string): Promise<string> {
  const site = await db.site.findUnique({ where: { id: siteId }, select: { id: true, domain: true } });
  if (!site) throw new UserFacingError("Site not found.");

  return startJob({ siteId, type: "AUDIT", total: AUDIT_PAGE_LIMIT }, async ({ jobId, setProgress }) => {
    const origin = await resolveOrigin(site.domain);

    const [robotsTxt, llmsTxt] = await Promise.all([fetchText(`${origin}/robots.txt`), fetchText(`${origin}/llms.txt`)]);
    const robots = parseRobots(robotsTxt ?? "");
    const sitemapUrls = robots.sitemaps.length > 0 ? robots.sitemaps : [`${origin}/sitemap.xml`];
    const fromSitemaps = await discoverFromSitemaps(sitemapUrls, site.domain, AUDIT_PAGE_LIMIT);

    type PageRow = {
      url: string;
      statusCode: number;
      title: string | null;
      metaDescription: string | null;
      h1Count: number;
      wordCount: number;
      canonical: string | null;
      schemaTypes: string[];
      imagesMissingAlt: number;
      issues: AuditIssue[];
    };
    const rows: PageRow[] = [];

    await crawl({
      startUrls: [`${origin}/`, ...fromSitemaps],
      domain: site.domain,
      limit: AUDIT_PAGE_LIMIT,
      onPage: async ({ page, analysis }) => {
        rows.push({
          url: page.finalUrl,
          statusCode: page.statusCode,
          title: analysis?.title ?? null,
          metaDescription: analysis?.metaDescription ?? null,
          h1Count: analysis?.h1Count ?? 0,
          wordCount: analysis?.wordCount ?? 0,
          canonical: analysis?.canonical ?? null,
          schemaTypes: analysis?.schemaTypes ?? [],
          imagesMissingAlt: analysis?.imagesMissingAlt ?? 0,
          issues: pageIssues(analysis, page.statusCode),
        });
        await setProgress(rows.length);
      },
    });

    addDuplicateIssues(rows);
    await db.auditPage.createMany({ data: rows.map((row) => ({ ...row, jobId })) });
    await setProgress(rows.length, rows.length);

    let pageSpeed: PageSpeedResult | null = null;
    let pageSpeedError: string | null = null;
    try {
      pageSpeed = await runPageSpeed(`${origin}/`);
    } catch (err) {
      pageSpeedError = toErrorMessage(err, "audit:pagespeed");
    }

    const meta: AuditMeta = {
      origin,
      robotsFound: robotsTxt !== null,
      sitemapFound: fromSitemaps.length > 0,
      llmsTxtFound: llmsTxt !== null && llmsTxt.trim().length > 0 && !llmsTxt.trimStart().startsWith("<"),
      crawlers: AI_CRAWLERS.map((c) => ({ ...c, blocked: isFullyBlocked(robots, c.agent) })),
      pageSpeed,
      pageSpeedError,
      pagesCrawled: rows.length,
    };
    return meta;
  });
}
