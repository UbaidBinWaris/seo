import "server-only";
import { getRankingsByQuery } from "@/lib/analytics";
import { db } from "@/lib/db";
import { UserFacingError } from "@/lib/errors";
import { integrationState } from "@/lib/integrations/status";
import { startJob } from "@/lib/jobs";
import { lookUpVolumes } from "@/lib/keyword-research";
import { marketFor } from "@/lib/markets";

/**
 * Rankings from Search Console: your real average Google position, clicks, and impressions for each
 * tracked keyword over the last 7 days of data. Free and unlimited, but it only knows searches where
 * Google showed your site at least once; a keyword you don't rank for at all comes back empty.
 * Keywords still missing a search count get one from Bing on the way.
 */
export async function startRankCheck(siteId: string): Promise<string> {
  const site = await db.site.findUnique({
    where: { id: siteId },
    include: { keywords: { select: { id: true, keyword: true, searchVolume: true } } },
  });
  if (!site) throw new UserFacingError("Site not found.");
  if (!integrationState().google) throw new UserFacingError("Connect Google first (see Setup). Rankings come from Search Console.");
  if (!site.gscProperty) throw new UserFacingError("Pick this site's Search Console property in Settings first.");
  if (site.keywords.length === 0) throw new UserFacingError("Save some keywords first, then check rankings.");

  const property = site.gscProperty;
  const keywords = site.keywords;
  const market = marketFor(site);

  return startJob({ siteId, type: "RANK_CHECK", total: keywords.length }, async ({ jobId, setProgress }) => {
    const rankings = await getRankingsByQuery(property, 7);
    await db.rankCheck.createMany({
      data: keywords.map((keyword) => {
        const found = rankings.get(keyword.keyword.toLowerCase());
        return {
          keywordId: keyword.id,
          jobId,
          position: found ? Math.round(found.position * 10) / 10 : null,
          url: found?.page ?? null,
          clicks: found?.clicks ?? 0,
          impressions: found?.impressions ?? 0,
        };
      }),
    });
    await setProgress(keywords.length);

    const missing = keywords.filter((k) => k.searchVolume === null);
    const lookup = await lookUpVolumes(missing.map((k) => k.keyword), market);
    await db.$transaction(
      missing.flatMap((k) => {
        const monthly = lookup.volumes.get(k.keyword)?.monthly;
        return monthly === undefined || monthly === null ? [] : [db.keyword.update({ where: { id: k.id }, data: { searchVolume: monthly } })];
      }),
    );

    return {
      checked: keywords.length,
      shownOnGoogle: keywords.filter((k) => rankings.has(k.keyword.toLowerCase())).length,
      searchCountsAdded: lookup.volumes.size,
      searchCountError: lookup.error,
    };
  });
}
