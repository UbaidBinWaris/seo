import { z } from "zod";

/**
 * Schemas for reading saved ResearchQuery.results back out of the database.
 * Stored JSON is external data as far as the type system knows, so it's validated, never cast.
 * Fields added later get defaults so older saved results still open.
 */

export const KeywordIdeaSchema = z.object({
  keyword: z.string(),
  /** Monthly Bing searches; null = not looked up or Bing has no data */
  searchVolume: z.number().int().nullable(),
  /** % change vs the previous 4 weeks on Bing */
  trend: z.number().nullable().default(null),
  intent: z.string().nullable(),
  /** Google suggests it for the bare topic: one of the most-searched variants */
  popular: z.boolean().default(false),
  /** Your average Google position for it (Search Console, last 28 days) */
  yourPosition: z.number().nullable().default(null),
});
export type KeywordIdea = z.infer<typeof KeywordIdeaSchema>;

export const KeywordIdeasResultSchema = z.array(KeywordIdeaSchema);

export const CompetitorKeywordSchema = z.object({
  keyword: z.string(),
  /** Their page that targets it */
  url: z.string(),
  searchVolume: z.number().int().nullable(),
  trend: z.number().nullable().default(null),
  intent: z.string().nullable(),
});
export type CompetitorKeyword = z.infer<typeof CompetitorKeywordSchema>;

export const CompetitorScanResultSchema = z.object({
  domain: z.string(),
  pagesScanned: z.number().int(),
  keywords: z.array(CompetitorKeywordSchema),
});
export type CompetitorScanResult = z.infer<typeof CompetitorScanResultSchema>;

export const CompetitorSuggestionSchema = z.object({
  domain: z.string(),
  /** How often AI answers cited this site for your questions (0 when ChatGPT named it directly) */
  citations: z.number().int(),
  /** How many of your questions it was cited for */
  prompts: z.number().int(),
  source: z.enum(["ai_citations", "ai_search"]),
});
export type CompetitorSuggestion = z.infer<typeof CompetitorSuggestionSchema>;

export const CompetitorSuggestionsSchema = z.array(CompetitorSuggestionSchema);

export const IndexNowSubmissionSchema = z.object({ sent: z.number().int() });
