"use server";

import { revalidatePath } from "next/cache";
import { discoverCompetitors, scanCompetitorSite } from "@/lib/competitor-research";
import { db } from "@/lib/db";
import { fail, ok, toErrorMessage, type ActionResult } from "@/lib/result";

const competitorsPath = (siteId: string): string => `/sites/${siteId}/competitors`;

export async function findCompetitors(siteId: string): Promise<ActionResult<{ count: number }>> {
  try {
    const site = await db.site.findUnique({ where: { id: siteId } });
    if (!site) return fail("Site not found.");
    const suggestions = await discoverCompetitors(site);
    await db.researchQuery.create({
      data: { siteId, kind: "competitor_discovery", input: site.domain, results: suggestions },
    });
    revalidatePath(competitorsPath(siteId));
    return ok({ count: suggestions.length });
  } catch (err) {
    return fail(toErrorMessage(err, "findCompetitors"));
  }
}

/** Reads a competitor's pages and works out which searches they target. */
export async function scanCompetitor(siteId: string, competitorId: string): Promise<ActionResult<{ count: number; notes: string[] }>> {
  try {
    const competitor = await db.competitor.findFirst({ where: { id: competitorId, siteId }, include: { site: true } });
    if (!competitor) return fail("Competitor not found.");
    const { result, notes } = await scanCompetitorSite(competitor.site, competitor.domain);
    await db.researchQuery.create({
      data: { siteId, kind: "competitor_keywords", input: competitor.domain, results: result },
    });
    revalidatePath(competitorsPath(siteId));
    return ok({ count: result.keywords.length, notes });
  } catch (err) {
    return fail(toErrorMessage(err, "scanCompetitor"));
  }
}
