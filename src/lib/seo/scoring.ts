export type KeywordOpportunityInput = {
  /** Monthly searches on Bing; null when unknown. Bing sees roughly a tenth of Google's searches. */
  searchVolume: number | null;
  /** informational | navigational | commercial | transactional (null when unknown) */
  intent: string | null;
  /** Your Google position from Search Console; null = Google hasn't shown your site for it yet */
  currentPosition: number | null;
};

/**
 * 0-100: how worthwhile this keyword is to work on next. Sorts the Keywords page.
 *
 * ── USER CONTRIBUTION ──────────────────────────────────────────────────────
 * Which keyword to work on first is a business judgement, not a formula with
 * one right answer. The line below is only a baseline (search volume, log-scaled:
 * 10 → 25, 100 → 50, 1,000 → 75, 10,000+ → 100). Replace it with your weighting
 * of volume, buying intent and how close you already are to page 1 (positions
 * 4-20 are usually the fastest wins). Keep the result between 0 and 100; null
 * inputs mean "unknown".
 * ───────────────────────────────────────────────────────────────────────────
 */
export function scoreKeywordOpportunity(input: KeywordOpportunityInput): number {
  const volume = input.searchVolume ?? 0;
  return Math.round(Math.min(100, Math.log10(volume + 1) * 25));
}
