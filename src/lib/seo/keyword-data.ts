import { z } from "zod";

// ─── Autocomplete expansion ─────────────────────────────────────────────────

export type ExpansionQuery = {
  query: string;
  /** 0 = the seed itself: what Google suggests here is the most-searched way to finish it */
  depth: 0 | 1;
};

const LATIN_SCRIPT = new Set(["en", "es", "fr", "de", "nl"]);
const QUESTION_PREFIXES = ["how", "what", "why", "which", "best"];
const SUFFIXES = ["vs", "for", "near me", "price", "ideas"];

export function normalizeKeyword(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * The searches to send to autocomplete for one seed: the seed, the seed plus each letter (Latin
 * scripts only), and for English, question and buying modifiers. Each returns up to ~10 completions.
 */
export function buildExpansionQueries(seed: string, languageCode: string): ExpansionQuery[] {
  const base = normalizeKeyword(seed);
  if (!base) return [];
  const queries: ExpansionQuery[] = [{ query: base, depth: 0 }];
  if (LATIN_SCRIPT.has(languageCode)) {
    for (let code = 97; code <= 122; code += 1) queries.push({ query: `${base} ${String.fromCodePoint(code)}`, depth: 1 });
  }
  if (languageCode === "en") {
    for (const prefix of QUESTION_PREFIXES) queries.push({ query: `${prefix} ${base}`, depth: 1 });
    for (const suffix of SUFFIXES) queries.push({ query: `${base} ${suffix}`, depth: 1 });
  }
  return queries;
}

// Google (client=firefox) and DuckDuckGo (type=list) answer in the same shape: ["query", ["a", "b", …], …]
const SuggestResponseSchema = z.tuple([z.string(), z.array(z.string())]).rest(z.unknown());

export function parseSuggestResponse(json: unknown): string[] {
  const parsed = SuggestResponseSchema.safeParse(json);
  if (!parsed.success) throw new Error("Unexpected autocomplete response");
  return [...new Set(parsed.data[1].map(normalizeKeyword).filter((s) => s.length >= 2 && s.length <= 80))];
}

export type Suggestion = {
  keyword: string;
  /** Google suggests it for the bare seed: among the most-searched variants */
  popular: boolean;
  /** How many expansion searches returned it: a rough breadth signal */
  hits: number;
  /** Best position it reached in any suggestion list (0 = first) */
  bestRank: number;
};

/** Merges every suggestion list into one deduplicated list, most promising first. The seed is always included. */
export function mergeSuggestions(
  seed: string,
  results: readonly (ExpansionQuery & { suggestions: readonly string[] })[],
  limit: number,
): Suggestion[] {
  const merged = new Map<string, Suggestion>();
  const add = (keyword: string, rank: number, popular: boolean): void => {
    const current = merged.get(keyword);
    if (current) {
      current.hits += 1;
      current.bestRank = Math.min(current.bestRank, rank);
      current.popular ||= popular;
    } else {
      merged.set(keyword, { keyword, popular, hits: 1, bestRank: rank });
    }
  };
  for (const result of results) result.suggestions.forEach((keyword, rank) => add(keyword, rank, result.depth === 0));
  const base = normalizeKeyword(seed);
  if (base && !merged.has(base)) merged.set(base, { keyword: base, popular: true, hits: 1, bestRank: 0 });

  return [...merged.values()]
    .sort((a, b) => Number(b.popular) - Number(a.popular) || b.hits - a.hits || a.bestRank - b.bestRank)
    .slice(0, limit);
}

// ─── Bing Webmaster keyword stats ───────────────────────────────────────────

/** "/Date(1722470400000)/" or "/Date(1316645995221-0700)/" -> epoch ms. The offset doesn't change the instant. */
export function parseBingDate(value: string): number | null {
  const match = /\/Date\((-?\d+)(?:[+-]\d{4})?\)\//.exec(value);
  return match ? Number(match[1]) : null;
}

const DAY = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = 28;

export type VolumeSummary = {
  /** Searches in the last 28 days of data, scaled to 30 days. null = Bing returned nothing. */
  monthly: number | null;
  /** % change vs the 28 days before. null when there's no earlier data to compare. */
  trend: number | null;
};

/**
 * Bing returns an impressions history (weekly points in practice). Summing by date windows instead of
 * counting points keeps this right whether the points are daily or weekly.
 */
export function summarizeImpressions(points: readonly { date: number; impressions: number }[]): VolumeSummary {
  if (points.length === 0) return { monthly: null, trend: null };
  const latest = Math.max(...points.map((p) => p.date));
  const sumBetween = (from: number, to: number): number =>
    points.filter((p) => p.date > from && p.date <= to).reduce((sum, p) => sum + p.impressions, 0);

  const recentStart = latest - WINDOW_DAYS * DAY;
  const recent = sumBetween(recentStart, latest);
  const hasEarlier = points.some((p) => p.date <= recentStart);
  const previous = sumBetween(recentStart - WINDOW_DAYS * DAY, recentStart);
  return {
    monthly: Math.round((recent * 30) / WINDOW_DAYS),
    trend: hasEarlier && previous > 0 ? Math.round(((recent - previous) / previous) * 100) : null,
  };
}
