import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";
import { UserFacingError } from "@/lib/errors";

const PageSpeedSchema = z.object({
  lighthouseResult: z
    .object({
      categories: z
        .object({
          performance: z.object({ score: z.number().nullish() }).nullish(),
          seo: z.object({ score: z.number().nullish() }).nullish(),
        })
        .nullish(),
      audits: z.record(z.string(), z.object({ numericValue: z.number().nullish() })).nullish(),
    })
    .nullish(),
});

export type PageSpeedResult = {
  url: string;
  /** 0-100 Lighthouse scores, mobile */
  performance: number | null;
  seo: number | null;
  lcpMs: number | null;
  cls: number | null;
  tbtMs: number | null;
};

function score(value: number | null | undefined): number | null {
  return value === null || value === undefined ? null : Math.round(value * 100);
}

/** Google PageSpeed Insights (mobile). Works without a key at low volume. */
export async function runPageSpeed(url: string): Promise<PageSpeedResult> {
  const params = new URLSearchParams({ url, strategy: "mobile" });
  params.append("category", "performance");
  params.append("category", "seo");
  const key = env().PAGESPEED_API_KEY;
  if (key) params.set("key", key);

  let response: Response;
  try {
    response = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params}`, {
      signal: AbortSignal.timeout(120_000),
      cache: "no-store",
    });
  } catch (err) {
    throw new UserFacingError("PageSpeed Insights didn't respond in time.", { cause: err });
  }
  if (!response.ok) {
    throw new UserFacingError(
      response.status === 429
        ? "PageSpeed Insights rate limit reached. Add a free PAGESPEED_API_KEY (see Setup)."
        : `PageSpeed Insights failed (HTTP ${response.status}).`,
    );
  }

  const parsed = PageSpeedSchema.safeParse(await response.json());
  if (!parsed.success) throw new Error(`Unexpected PageSpeed response: ${parsed.error.message}`);
  const result = parsed.data.lighthouseResult;
  const audits = result?.audits ?? {};
  return {
    url,
    performance: score(result?.categories?.performance?.score),
    seo: score(result?.categories?.seo?.score),
    lcpMs: audits["largest-contentful-paint"]?.numericValue ?? null,
    cls: audits["cumulative-layout-shift"]?.numericValue ?? null,
    tbtMs: audits["total-blocking-time"]?.numericValue ?? null,
  };
}
