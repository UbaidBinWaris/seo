import "server-only";
import { z } from "zod";
import { memo } from "@/lib/cache";
import { env } from "@/lib/env";
import { UserFacingError } from "@/lib/errors";
import type { Market } from "@/lib/markets";
import { parseBingDate, summarizeImpressions, type VolumeSummary } from "@/lib/seo/keyword-data";
import { addDays, isoDate } from "@/lib/utils";

/**
 * Bing Webmaster Tools API: free with an account and a verified site. Its keyword research gives real
 * search counts, but only Bing's, which are roughly a tenth of Google's and miss rare searches.
 * Treat the numbers as a way to compare keywords, not as Google volume.
 * The key travels in the query string, so URLs built here are never logged or put in errors.
 */

const BASE_URL = "https://ssl.bing.com/webmaster/api.svc/json";
const WEEK = 7 * 24 * 60 * 60 * 1000;

const ErrorSchema = z.object({ ErrorCode: z.number(), Message: z.string() });

function apiKey(): string {
  const key = env().BING_WEBMASTER_API_KEY;
  if (!key) throw new UserFacingError("Bing Webmaster Tools isn't connected. Add BING_WEBMASTER_API_KEY (see Setup).");
  return key;
}

/** Bing wants a lowercase country and a language-region code: "pk" and "en-PK". */
export function bingMarket(market: Market): { country: string; language: string } {
  return { country: market.country.toLowerCase(), language: `${market.languageCode}-${market.country.toUpperCase()}` };
}

async function bingGet<T>(method: string, params: Record<string, string>, schema: z.ZodType<T>): Promise<T> {
  const query = new URLSearchParams({ ...params, apikey: apiKey() });
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}/${method}?${query}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
  } catch {
    throw new UserFacingError("Couldn't reach Bing Webmaster Tools. Check the server's internet connection.");
  }
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ErrorSchema.safeParse(json);
    const message = error.success ? error.data.Message : `HTTP ${response.status}`;
    if (/InvalidApiKey/i.test(message)) {
      throw new UserFacingError("Bing rejected the API key. Copy it again from Bing Webmaster Tools → Settings → API access.");
    }
    if (/Throttl|Quota/i.test(message) || response.status === 429) {
      throw new UserFacingError("Bing's daily API limit is used up. Search counts will work again tomorrow.");
    }
    throw new UserFacingError(`Bing Webmaster Tools said: ${message}`);
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new Error(`Unexpected Bing ${method} response: ${parsed.error.message}`);
  return parsed.data;
}

const KeywordStatsSchema = z.object({
  d: z
    .array(z.object({ Date: z.string(), Impressions: z.number(), BroadImpressions: z.number().optional() }))
    .nullable(),
});

/** Monthly Bing searches for one keyword, with its trend. Cached for a week. */
export function keywordVolume(keyword: string, market: Market): Promise<VolumeSummary> {
  const { country, language } = bingMarket(market);
  const q = keyword.toLowerCase().trim();
  return memo(`bing:stats:${country}:${language}:${q}`, WEEK, async () => {
    const data = await bingGet("GetKeywordStats", { q, country, language }, KeywordStatsSchema);
    const points = (data.d ?? []).flatMap((point) => {
      const date = parseBingDate(point.Date);
      return date === null ? [] : [{ date, impressions: point.Impressions }];
    });
    return summarizeImpressions(points);
  });
}

const RelatedSchema = z.object({
  d: z.array(z.object({ Query: z.string(), Impressions: z.number() })).nullable(),
});

/** Searches Bing considers related to `keyword`, with their searches over the last 30 days. Cached for a week. */
export function relatedKeywords(keyword: string, market: Market): Promise<{ keyword: string; monthly: number }[]> {
  const { country, language } = bingMarket(market);
  const q = keyword.toLowerCase().trim();
  return memo(`bing:related:${country}:${language}:${q}`, WEEK, async () => {
    const end = addDays(new Date(), -2);
    const data = await bingGet(
      "GetRelatedKeywords",
      { q, country, language, startDate: isoDate(addDays(end, -29)), endDate: isoDate(end) },
      RelatedSchema,
    );
    return (data.d ?? []).map((row) => ({ keyword: row.Query.toLowerCase().trim(), monthly: row.Impressions }));
  });
}
