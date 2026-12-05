export type SearchRow = {
  query: string;
  clicks: number;
  impressions: number;
  /** 0-1 */
  ctr: number;
  position: number;
};

export type OpportunityKind = "quick-win" | "low-ctr";
export type Opportunity = SearchRow & { kind: OpportunityKind; potentialClicks: number };

/** Rough share of clicks a page-1 result gets, by position. Industry averages, only good for ranking ideas. */
const EXPECTED_CTR = [0.28, 0.16, 0.11, 0.08, 0.06, 0.045, 0.035, 0.03, 0.025, 0.02];

export function expectedCtr(position: number): number {
  const index = Math.max(1, Math.round(position)) - 1;
  return EXPECTED_CTR[index] ?? 0.01;
}

/**
 * quick-win: you're on page 1-2 but not top 3. Improving the page can move it up.
 * low-ctr:   you already rank well but few searchers click. Rewrite the title and description.
 */
export function classifyQuery(row: SearchRow): OpportunityKind | null {
  if (row.position > 3 && row.position <= 20 && row.impressions >= 50) return "quick-win";
  if (row.position <= 10 && row.impressions >= 100 && row.ctr < expectedCtr(row.position) * 0.5) return "low-ctr";
  return null;
}

/** Search Console queries worth working on, biggest extra-click potential first. */
export function findOpportunities(rows: readonly SearchRow[], limit = 20): Opportunity[] {
  const found: Opportunity[] = [];
  for (const row of rows) {
    const kind = classifyQuery(row);
    if (!kind) continue;
    const targetCtr = kind === "quick-win" ? expectedCtr(3) : expectedCtr(row.position);
    const potentialClicks = Math.round(row.impressions * targetCtr - row.clicks);
    if (potentialClicks > 0) found.push({ ...row, kind, potentialClicks });
  }
  return found.sort((a, b) => b.potentialClicks - a.potentialClicks).slice(0, limit);
}
