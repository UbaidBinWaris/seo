import "server-only";
import { memo } from "@/lib/cache";
import { UserFacingError } from "@/lib/errors";
import type { Market } from "@/lib/markets";
import { buildExpansionQueries, mergeSuggestions, parseSuggestResponse, type Suggestion } from "@/lib/seo/keyword-data";
import { mapWithConcurrency } from "@/lib/utils";

/**
 * Free keyword ideas from search-box suggestions: what people really type, in your country and language.
 * Google's suggest endpoint is unofficial and keyless; DuckDuckGo's answers in the same format and is
 * used when Google refuses a request. Neither gives search counts (Bing does: see bing.ts).
 */

const USER_AGENT = "Mozilla/5.0 (compatible; SEOStudio/1.0)";
const DAY = 24 * 60 * 60 * 1000;
export const SUGGESTION_LIMIT = 300;

async function fetchSuggestions(url: string): Promise<string[]> {
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json, text/javascript" },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`HTTP ${response.status}`);
  }
  return parseSuggestResponse(await response.json());
}

function googleUrl(query: string, market: Market): string {
  const params = new URLSearchParams({
    client: "firefox",
    hl: market.languageCode,
    gl: market.country.toLowerCase(),
    ie: "UTF-8",
    oe: "UTF-8",
    q: query,
  });
  return `https://suggestqueries.google.com/complete/search?${params}`;
}

function duckDuckGoUrl(query: string, market: Market): string {
  // DuckDuckGo regions are "<country>-<language>", and it calls the UK "uk".
  const country = market.country === "GB" ? "uk" : market.country.toLowerCase();
  const params = new URLSearchParams({ q: query, type: "list", kl: `${country}-${market.languageCode}` });
  return `https://duckduckgo.com/ac/?${params}`;
}

async function suggest(query: string, market: Market): Promise<string[]> {
  try {
    return await fetchSuggestions(googleUrl(query, market));
  } catch (googleError) {
    try {
      return await fetchSuggestions(duckDuckGoUrl(query, market));
    } catch (duckError) {
      throw new AggregateError([googleError, duckError], "Both autocomplete sources failed");
    }
  }
}

/** Expands one seed into up to 300 real searches. Cached for a day: suggestions change slowly. */
export function expandKeyword(seed: string, market: Market): Promise<Suggestion[]> {
  const key = `autocomplete:${market.country}:${market.languageCode}:${seed.toLowerCase().trim()}`;
  return memo(key, DAY, async () => {
    const queries = buildExpansionQueries(seed, market.languageCode);
    let failed = 0;
    const results = await mapWithConcurrency(queries, 4, async (query) => {
      try {
        return { ...query, suggestions: await suggest(query.query, market) };
      } catch (err) {
        failed += 1;
        console.warn(`[autocomplete] "${query.query}" failed`, err);
        return { ...query, suggestions: [] };
      }
    });
    if (queries.length > 0 && failed === queries.length) {
      throw new UserFacingError("Google and DuckDuckGo suggestions didn't answer. Wait a few minutes and try again.");
    }
    return mergeSuggestions(seed, results, SUGGESTION_LIMIT);
  });
}
