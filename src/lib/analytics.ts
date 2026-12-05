import "server-only";
import { runGa4Report, searchAnalytics, type GscRow } from "@/lib/integrations/google";
import type { QueryPageRow } from "@/lib/seo/insights";
import type { SearchRow } from "@/lib/seo/opportunities";
import { addDays, isoDate } from "@/lib/utils";

export const RANGE_OPTIONS = [7, 28, 90] as const;
export type RangeDays = (typeof RANGE_OPTIONS)[number];

export function parseRange(value: string | string[] | undefined): RangeDays {
  const days = Number(Array.isArray(value) ? value[0] : value);
  return (RANGE_OPTIONS as readonly number[]).includes(days) ? (days as RangeDays) : 28;
}

type DateWindow = { startDate: string; endDate: string };

/** Search Console data lags ~2 days, so windows end 2 days ago to compare complete periods. */
function searchWindows(days: number): { current: DateWindow; previous: DateWindow } {
  const end = addDays(new Date(), -2);
  const start = addDays(end, -(days - 1));
  const previousEnd = addDays(start, -1);
  const previousStart = addDays(previousEnd, -(days - 1));
  return {
    current: { startDate: isoDate(start), endDate: isoDate(end) },
    previous: { startDate: isoDate(previousStart), endDate: isoDate(previousEnd) },
  };
}

// ─── Search Console ─────────────────────────────────────────────────────────

export type SearchTotals = { clicks: number; impressions: number; ctr: number; position: number };

function toTotals(row: GscRow | undefined): SearchTotals {
  return row
    ? { clicks: row.clicks, impressions: row.impressions, ctr: row.ctr, position: row.position }
    : { clicks: 0, impressions: 0, ctr: 0, position: 0 };
}

export async function getSearchSummary(
  property: string,
  days: number,
): Promise<{ current: SearchTotals; previous: SearchTotals }> {
  const windows = searchWindows(days);
  const [current, previous] = await Promise.all([
    searchAnalytics(property, windows.current),
    searchAnalytics(property, windows.previous),
  ]);
  return { current: toTotals(current[0]), previous: toTotals(previous[0]) };
}

export async function getTopQueries(property: string, days: number, limit = 500): Promise<SearchRow[]> {
  const rows = await searchAnalytics(property, { ...searchWindows(days).current, dimensions: ["query"], rowLimit: limit });
  return rows.map((row) => ({
    query: row.keys[0] ?? "",
    clicks: row.clicks,
    impressions: row.impressions,
    ctr: row.ctr,
    position: row.position,
  }));
}

export type PageRow = Omit<SearchRow, "query"> & { page: string };

export async function getTopPages(property: string, days: number, limit = 25): Promise<PageRow[]> {
  const rows = await searchAnalytics(property, { ...searchWindows(days).current, dimensions: ["page"], rowLimit: limit });
  return rows.map((row) => ({
    page: row.keys[0] ?? "",
    clicks: row.clicks,
    impressions: row.impressions,
    ctr: row.ctr,
    position: row.position,
  }));
}

export type QueryRanking = { position: number; clicks: number; impressions: number; page: string | null };

/**
 * Per search: your average position, clicks and impressions, plus the page Google showed most.
 * Used as free rank tracking. Keys are lowercase queries.
 */
export async function getRankingsByQuery(property: string, days: number): Promise<Map<string, QueryRanking>> {
  const window = searchWindows(days).current;
  const [byQuery, byQueryPage] = await Promise.all([
    searchAnalytics(property, { ...window, dimensions: ["query"], rowLimit: 25_000 }),
    searchAnalytics(property, { ...window, dimensions: ["query", "page"], rowLimit: 25_000 }),
  ]);
  const bestPage = new Map<string, GscRow>();
  for (const row of byQueryPage) {
    const query = (row.keys[0] ?? "").toLowerCase();
    const current = bestPage.get(query);
    if (!current || row.clicks > current.clicks || (row.clicks === current.clicks && row.impressions > current.impressions)) {
      bestPage.set(query, row);
    }
  }
  const rankings = new Map<string, QueryRanking>();
  for (const row of byQuery) {
    const query = (row.keys[0] ?? "").toLowerCase();
    rankings.set(query, {
      position: row.position,
      clicks: row.clicks,
      impressions: row.impressions,
      page: bestPage.get(query)?.keys[1] ?? null,
    });
  }
  return rankings;
}

/** Clicks per page in this period and the one before, for spotting pages that are losing traffic. */
export async function getPagesOverTime(property: string, days: number): Promise<{ current: PageRow[]; previous: PageRow[] }> {
  const windows = searchWindows(days);
  const toRows = (rows: GscRow[]): PageRow[] =>
    rows.map((row) => ({ page: row.keys[0] ?? "", clicks: row.clicks, impressions: row.impressions, ctr: row.ctr, position: row.position }));
  const [current, previous] = await Promise.all([
    searchAnalytics(property, { ...windows.current, dimensions: ["page"], rowLimit: 5000 }),
    searchAnalytics(property, { ...windows.previous, dimensions: ["page"], rowLimit: 5000 }),
  ]);
  return { current: toRows(current), previous: toRows(previous) };
}

/** Every search × page pair, for finding pages that compete with each other. */
export async function getQueryPageRows(property: string, days: number): Promise<QueryPageRow[]> {
  const rows = await searchAnalytics(property, { ...searchWindows(days).current, dimensions: ["query", "page"], rowLimit: 25_000 });
  return rows.map((row) => ({
    query: row.keys[0] ?? "",
    page: row.keys[1] ?? "",
    clicks: row.clicks,
    impressions: row.impressions,
    position: row.position,
  }));
}

// ─── Google Analytics 4 ─────────────────────────────────────────────────────

export type TrafficTotals = { sessions: number; engagedSessions: number; keyEvents: number };

const TOTAL_METRICS = [{ name: "sessions" }, { name: "engagedSessions" }, { name: "keyEvents" }];

function currentRange(days: number): { startDate: string; endDate: string } {
  return { startDate: `${days}daysAgo`, endDate: "yesterday" };
}

export async function getTrafficSummary(
  propertyId: string,
  days: number,
): Promise<{ current: TrafficTotals; previous: TrafficTotals }> {
  const toTotals = (metrics: number[] | undefined): TrafficTotals => ({
    sessions: metrics?.[0] ?? 0,
    engagedSessions: metrics?.[1] ?? 0,
    keyEvents: metrics?.[2] ?? 0,
  });
  const [current, previous] = await Promise.all([
    runGa4Report(propertyId, { dateRanges: [currentRange(days)], metrics: TOTAL_METRICS }),
    runGa4Report(propertyId, {
      dateRanges: [{ startDate: `${days * 2}daysAgo`, endDate: `${days + 1}daysAgo` }],
      metrics: TOTAL_METRICS,
    }),
  ]);
  return { current: toTotals(current[0]?.metrics), previous: toTotals(previous[0]?.metrics) };
}

export async function getTrafficByChannel(propertyId: string, days: number): Promise<{ channel: string; sessions: number }[]> {
  const rows = await runGa4Report(propertyId, {
    dateRanges: [currentRange(days)],
    dimensions: [{ name: "sessionDefaultChannelGroup" }],
    metrics: [{ name: "sessions" }],
    orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
    limit: 10,
  });
  return rows.map((row) => ({ channel: row.dimensions[0] ?? "(other)", sessions: row.metrics[0] ?? 0 }));
}

export type LandingPageRow = { page: string; sessions: number; engagementRate: number; keyEvents: number };

export async function getTopLandingPages(propertyId: string, days: number): Promise<LandingPageRow[]> {
  const rows = await runGa4Report(propertyId, {
    dateRanges: [currentRange(days)],
    dimensions: [{ name: "landingPage" }],
    metrics: [{ name: "sessions" }, { name: "engagementRate" }, { name: "keyEvents" }],
    orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
    limit: 20,
  });
  return rows.map((row) => ({
    page: row.dimensions[0] ?? "",
    sessions: row.metrics[0] ?? 0,
    engagementRate: row.metrics[1] ?? 0,
    keyEvents: row.metrics[2] ?? 0,
  }));
}

/** Visitors who clicked through from AI assistants. The most direct GEO result you can measure. */
const AI_SOURCES = "chatgpt|openai|perplexity|gemini|bard|copilot|claude|anthropic|deepseek|grok|you\\.com|phind";

export async function getAiReferrals(propertyId: string, days: number): Promise<{ source: string; sessions: number }[]> {
  const rows = await runGa4Report(propertyId, {
    dateRanges: [currentRange(days)],
    dimensions: [{ name: "sessionSource" }],
    metrics: [{ name: "sessions" }],
    dimensionFilter: { filter: { fieldName: "sessionSource", stringFilter: { matchType: "PARTIAL_REGEXP", value: AI_SOURCES, caseSensitive: false } } },
    orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
    limit: 20,
  });
  return rows.map((row) => ({ source: row.dimensions[0] ?? "", sessions: row.metrics[0] ?? 0 }));
}
