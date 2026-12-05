"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { discoverCompetitors, domainKeywords, keywordGap } from "@/lib/integrations/dataforseo";
import { marketFor } from "@/lib/markets";
import { fail, ok, toErrorMessage, type ActionResult } from "@/lib/result";

const competitorsPath = (siteId: string): string => `/sites/${siteId}/competitors`;

export async function findCompetitors(siteId: string): Promise<ActionResult<{ count: number }>> {
  try {
    const site = await db.site.findUnique({ where: { id: siteId } });
    if (!site) return fail("Site not found.");
    const suggestions = await discoverCompetitors(site.domain, marketFor(site));
    await db.researchQuery.create({
      data: { siteId, kind: "competitor_discovery", input: site.domain, results: suggestions },
    });
    revalidatePath(competitorsPath(siteId));
    return ok({ count: suggestions.length });
  } catch (err) {
    return fail(toErrorMessage(err, "findCompetitors"));
  }
}

async function loadCompetitor(siteId: string, competitorId: string) {
  return db.competitor.findFirst({ where: { id: competitorId, siteId }, include: { site: true } });
}

export async function loadCompetitorKeywords(siteId: string, competitorId: string): Promise<ActionResult<{ count: number }>> {
  try {
    const competitor = await loadCompetitor(siteId, competitorId);
    if (!competitor) return fail("Competitor not found.");
    const result = await domainKeywords(competitor.domain, marketFor(competitor.site));
    await db.researchQuery.create({
      data: { siteId, kind: "competitor_keywords", input: competitor.domain, results: result },
    });
    revalidatePath(competitorsPath(siteId));
    return ok({ count: result.keywords.length });
  } catch (err) {
    return fail(toErrorMessage(err, "loadCompetitorKeywords"));
  }
}

export async function loadKeywordGap(siteId: string, competitorId: string): Promise<ActionResult<{ count: number }>> {
  try {
    const competitor = await loadCompetitor(siteId, competitorId);
    if (!competitor) return fail("Competitor not found.");
    const gap = await keywordGap(competitor.domain, competitor.site.domain, marketFor(competitor.site));
    await db.researchQuery.create({ data: { siteId, kind: "keyword_gap", input: competitor.domain, results: gap } });
    revalidatePath(competitorsPath(siteId));
    return ok({ count: gap.length });
  } catch (err) {
    return fail(toErrorMessage(err, "loadKeywordGap"));
  }
}
