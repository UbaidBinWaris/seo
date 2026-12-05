import "server-only";
import type { Site } from "@prisma/client";
import { getTopQueries } from "@/lib/analytics";
import { expandKeyword } from "@/lib/integrations/autocomplete";
import { keywordVolume, relatedKeywords } from "@/lib/integrations/bing";
import { integrationState } from "@/lib/integrations/status";
import { marketFor, type Market } from "@/lib/markets";
import type { KeywordIdea } from "@/lib/research";
import { toErrorMessage } from "@/lib/result";
import { classifyIntent } from "@/lib/seo/intent";
import type { VolumeSummary } from "@/lib/seo/keyword-data";
import { mapWithConcurrency } from "@/lib/utils";

/** Bing lookups per research run: enough for the top ideas without eating the API's daily quota. */
export const VOLUME_LOOKUPS = 60;

export type VolumeLookup = { volumes: Map<string, VolumeSummary>; error: string | null };

/** Bing search counts for each keyword (first `limit`), three at a time. Failures are reported once, not thrown. */
export async function lookUpVolumes(keywords: readonly string[], market: Market, limit = VOLUME_LOOKUPS): Promise<VolumeLookup> {
  const volumes = new Map<string, VolumeSummary>();
  if (!integrationState().bing) return { volumes, error: null };
  let error: string | null = null;
  await mapWithConcurrency(keywords.slice(0, limit), 3, async (keyword) => {
    if (error) return; // after the first failure (bad key, quota) the rest would fail the same way
    try {
      volumes.set(keyword, await keywordVolume(keyword, market));
    } catch (err) {
      error = toErrorMessage(err, "bing:volume");
    }
  });
  return { volumes, error };
}

/** Your Google position per query over the last 28 days, when Search Console is linked. */
async function yourPositions(site: Site): Promise<{ positions: Map<string, number>; error: string | null }> {
  const positions = new Map<string, number>();
  if (!integrationState().google || !site.gscProperty) return { positions, error: null };
  try {
    for (const row of await getTopQueries(site.gscProperty, 28, 25_000)) positions.set(row.query.toLowerCase(), row.position);
    return { positions, error: null };
  } catch (err) {
    return { positions, error: toErrorMessage(err, "research:gsc") };
  }
}

export type ResearchOutcome = { ideas: KeywordIdea[]; notes: string[] };

/**
 * Free keyword research: real searches from autocomplete (plus Bing's related searches), search counts
 * from Bing, your Google position from Search Console, and a rule-based intent guess.
 */
export async function researchKeywordIdeas(site: Site, seed: string): Promise<ResearchOutcome> {
  const market = marketFor(site);
  const notes: string[] = [];
  const brands = [site.brandName, ...site.brandAliases];

  const [suggestions, related, gsc] = await Promise.all([
    expandKeyword(seed, market),
    integrationState().bing
      ? relatedKeywords(seed, market).catch((err: unknown) => {
          notes.push(`Bing related searches: ${toErrorMessage(err, "bing:related")}`);
          return [];
        })
      : Promise.resolve([]),
    yourPositions(site),
  ]);
  if (gsc.error) notes.push(`Search Console: ${gsc.error}`);

  const ideas = new Map<string, KeywordIdea>();
  const blank = (keyword: string): KeywordIdea => ({
    keyword,
    searchVolume: null,
    trend: null,
    intent: classifyIntent(keyword, brands),
    popular: false,
    yourPosition: gsc.positions.get(keyword) ?? null,
  });
  for (const s of suggestions) ideas.set(s.keyword, { ...blank(s.keyword), popular: s.popular });
  for (const r of related) {
    const idea = ideas.get(r.keyword) ?? blank(r.keyword);
    ideas.set(r.keyword, { ...idea, searchVolume: r.monthly });
  }

  // Look up counts for the most promising ideas that don't have one yet (autocomplete order is best-first).
  const needVolume = [...ideas.values()].filter((idea) => idea.searchVolume === null).map((idea) => idea.keyword);
  const lookup = await lookUpVolumes(needVolume, market);
  if (lookup.error) notes.push(`Bing search counts: ${lookup.error}`);
  for (const [keyword, volume] of lookup.volumes) {
    const idea = ideas.get(keyword);
    if (idea) ideas.set(keyword, { ...idea, searchVolume: volume.monthly, trend: volume.trend });
  }

  return { ideas: [...ideas.values()], notes };
}
