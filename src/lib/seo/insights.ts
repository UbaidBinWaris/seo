/** Search Console checks that catch problems early. Pure functions over GSC rows. */

type PageStats = { page: string; clicks: number; impressions: number; position: number };

export type DecliningPage = {
  page: string;
  clicksBefore: number;
  clicksNow: number;
  /** Negative percent, e.g. -45 */
  change: number;
  positionBefore: number;
  positionNow: number | null;
};

/**
 * Pages that lost at least `minDropPercent` of their clicks vs the period before, among pages that
 * had at least `minClicks` before (smaller numbers are noise). Biggest absolute loss first.
 */
export function findDecliningPages(
  current: readonly PageStats[],
  previous: readonly PageStats[],
  options: { minClicks?: number; minDropPercent?: number; limit?: number } = {},
): DecliningPage[] {
  const { minClicks = 10, minDropPercent = 30, limit = 10 } = options;
  const now = new Map(current.map((row) => [row.page, row]));
  return previous
    .filter((before) => before.clicks >= minClicks)
    .flatMap((before) => {
      const after = now.get(before.page);
      const clicksNow = after?.clicks ?? 0;
      const change = Math.round(((clicksNow - before.clicks) / before.clicks) * 100);
      if (-change < minDropPercent) return [];
      return [{ page: before.page, clicksBefore: before.clicks, clicksNow, change, positionBefore: before.position, positionNow: after?.position ?? null }];
    })
    .sort((a, b) => b.clicksBefore - b.clicksNow - (a.clicksBefore - a.clicksNow))
    .slice(0, limit);
}

export type QueryPageRow = { query: string; page: string; clicks: number; impressions: number; position: number };

export type Cannibalization = {
  query: string;
  impressions: number;
  pages: { page: string; clicks: number; impressions: number; position: number }[];
};

function withoutFragment(url: string): string {
  const hash = url.indexOf("#");
  return hash === -1 ? url : url.slice(0, hash);
}

/**
 * Searches where two or more of your pages each get a real share (`minShare`) of Google's impressions.
 * Google can't tell which page to rank, so both usually rank lower than one strong page would.
 */
export function findCannibalization(
  rows: readonly QueryPageRow[],
  options: { minImpressions?: number; minShare?: number; limit?: number } = {},
): Cannibalization[] {
  const { minImpressions = 20, minShare = 0.1, limit = 15 } = options;
  const byQuery = new Map<string, Map<string, QueryPageRow>>();
  for (const row of rows) {
    const page = withoutFragment(row.page);
    const pages = byQuery.get(row.query) ?? new Map<string, QueryPageRow>();
    const existing = pages.get(page);
    if (existing) {
      // Sitelink fragments (#section) of one page: merge, keeping the impression-weighted position.
      const impressions = existing.impressions + row.impressions;
      const position = impressions > 0 ? (existing.position * existing.impressions + row.position * row.impressions) / impressions : existing.position;
      pages.set(page, { ...existing, clicks: existing.clicks + row.clicks, impressions, position });
    } else {
      pages.set(page, { ...row, page });
    }
    byQuery.set(row.query, pages);
  }

  const found: Cannibalization[] = [];
  for (const [query, pages] of byQuery) {
    const list = [...pages.values()];
    const total = list.reduce((sum, p) => sum + p.impressions, 0);
    if (total < minImpressions) continue;
    const competing = list.filter((p) => p.impressions / total >= minShare);
    if (competing.length < 2) continue;
    found.push({
      query,
      impressions: total,
      pages: competing
        .sort((a, b) => b.impressions - a.impressions)
        .map(({ page, clicks, impressions, position }) => ({ page, clicks, impressions, position })),
    });
  }
  return found.sort((a, b) => b.impressions - a.impressions).slice(0, limit);
}
