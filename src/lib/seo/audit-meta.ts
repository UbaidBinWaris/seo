import { z } from "zod";

/** Site-wide audit findings stored in Job.meta. Validated on read: it's JSON from the database. */
export const AuditMetaSchema = z.object({
  origin: z.string(),
  robotsFound: z.boolean(),
  sitemapFound: z.boolean(),
  llmsTxtFound: z.boolean(),
  crawlers: z.array(z.object({ agent: z.string(), owner: z.string(), purpose: z.string(), blocked: z.boolean() })),
  pageSpeed: z
    .object({
      url: z.string(),
      performance: z.number().nullable(),
      seo: z.number().nullable(),
      lcpMs: z.number().nullable(),
      cls: z.number().nullable(),
      tbtMs: z.number().nullable(),
    })
    .nullable(),
  pageSpeedError: z.string().nullable(),
  pagesCrawled: z.number(),
});

export type AuditMeta = z.infer<typeof AuditMetaSchema>;

export type Rating = "good" | "ok" | "poor";

/** Google's Core Web Vitals thresholds (good / needs improvement / poor). */
export function rateMetric(metric: "lcpMs" | "cls" | "tbtMs" | "score", value: number): Rating {
  const limits = { lcpMs: [2500, 4000], cls: [0.1, 0.25], tbtMs: [200, 600] } as const;
  if (metric === "score") return value >= 90 ? "good" : value >= 50 ? "ok" : "poor";
  const [good, poor] = limits[metric];
  if (value <= good) return "good";
  return value <= poor ? "ok" : "poor";
}
