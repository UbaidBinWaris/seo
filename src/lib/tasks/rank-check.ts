import "server-only";
import { db } from "@/lib/db";
import { UserFacingError } from "@/lib/errors";
import { checkSerp } from "@/lib/integrations/dataforseo";
import { startJob } from "@/lib/jobs";
import { marketFor } from "@/lib/markets";
import { toErrorMessage } from "@/lib/result";
import { mapWithConcurrency } from "@/lib/utils";

/** Upper bound per run so one click can't spend more than ~$1.20 at live SERP prices. */
export const RANK_CHECK_LIMIT = 200;

export async function startRankCheck(siteId: string): Promise<string> {
  const site = await db.site.findUnique({
    where: { id: siteId },
    include: {
      keywords: {
        select: { id: true, keyword: true },
        orderBy: { searchVolume: { sort: "desc", nulls: "last" } },
        take: RANK_CHECK_LIMIT,
      },
    },
  });
  if (!site) throw new UserFacingError("Site not found.");
  if (site.keywords.length === 0) throw new UserFacingError("Save some keywords first, then check rankings.");

  const market = marketFor(site);
  const keywords = site.keywords;

  return startJob({ siteId, type: "RANK_CHECK", total: keywords.length }, async ({ jobId, setProgress }) => {
    const stats = { done: 0, failed: 0, lastError: null as string | null };
    await mapWithConcurrency(keywords, 3, async (keyword) => {
      try {
        const check = await checkSerp(keyword.keyword, site.domain, market);
        await db.rankCheck.create({ data: { keywordId: keyword.id, jobId, ...check } });
      } catch (err) {
        stats.failed += 1;
        stats.lastError = toErrorMessage(err, "rank-check");
      }
      stats.done += 1;
      await setProgress(stats.done);
    });
    if (stats.failed === keywords.length) {
      throw new UserFacingError(stats.lastError ?? "Every ranking check failed.");
    }
    return { checked: stats.done - stats.failed, failed: stats.failed, lastError: stats.lastError };
  });
}
