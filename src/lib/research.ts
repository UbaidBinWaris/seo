import { z } from "zod";
import { KeywordMetricsSchema } from "@/lib/validations";

/**
 * Schemas for reading cached ResearchQuery.results back out of the database.
 * Stored JSON is external data as far as the type system knows, so it's validated, never cast.
 */

export const RankedKeywordSchema = KeywordMetricsSchema.extend({
  position: z.number().nullable(),
  url: z.string().nullable(),
  estimatedTraffic: z.number().nullable(),
});
export type RankedKeywordRow = z.infer<typeof RankedKeywordSchema>;

export const KeywordIdeasResultSchema = z.array(KeywordMetricsSchema);

export const DomainKeywordsResultSchema = z.object({
  domain: z.string(),
  totalKeywords: z.number().nullable(),
  estimatedTraffic: z.number().nullable(),
  keywords: z.array(RankedKeywordSchema),
});

export const KeywordGapResultSchema = z.array(RankedKeywordSchema);

export const CompetitorSuggestionsSchema = z.array(
  z.object({
    domain: z.string(),
    sharedKeywords: z.number().nullable(),
    avgPosition: z.number().nullable(),
    estimatedTraffic: z.number().nullable(),
    totalKeywords: z.number().nullable(),
  }),
);
