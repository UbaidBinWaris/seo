import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";
import { UserFacingError } from "@/lib/errors";
import { recordUsage } from "@/lib/integrations/usage";
import type { Market } from "@/lib/markets";
import { analyzeSerpItems, type SerpCheck } from "@/lib/seo/serp";

const BASE_URL = "https://api.dataforseo.com/v3";
const OK = 20000;

const EnvelopeSchema = z.object({
  status_code: z.number(),
  status_message: z.string(),
  cost: z.number().nullish(),
  tasks: z
    .array(
      z.object({
        status_code: z.number(),
        status_message: z.string(),
        result: z.array(z.unknown()).nullish(),
      }),
    )
    .nullish(),
});

function credentials(): { login: string; password: string } {
  const { DATAFORSEO_LOGIN: login, DATAFORSEO_PASSWORD: password } = env();
  if (!login || !password) {
    throw new UserFacingError(
      "DataForSEO isn't connected. Add DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD to .env (see Setup).",
    );
  }
  return { login, password };
}

function describeStatus(code: number, message: string): string {
  if (code >= 40100 && code < 40200) {
    return `DataForSEO rejected your login (${message}). Use the API login and password from app.dataforseo.com → API Access.`;
  }
  if (code >= 40200 && code < 40300) {
    return `DataForSEO: ${message}. Your balance may be too low; top up at app.dataforseo.com.`;
  }
  return `DataForSEO error ${code}: ${message}`;
}

/** One live task in, its parsed `result` array out. Records the call's cost. */
async function request<T>(
  endpoint: string,
  task: Record<string, unknown> | null,
  resultSchema: z.ZodType<T>,
  operation: string,
): Promise<T[]> {
  const { login, password } = credentials();
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}/${endpoint}`, {
      method: task ? "POST" : "GET",
      headers: {
        Authorization: `Basic ${Buffer.from(`${login}:${password}`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: task ? JSON.stringify([task]) : undefined,
      signal: AbortSignal.timeout(120_000),
      cache: "no-store",
    });
  } catch (err) {
    throw new UserFacingError("Couldn't reach DataForSEO. Check your internet connection and try again.", {
      cause: err,
    });
  }

  const json: unknown = await response.json().catch(() => null);
  const envelope = EnvelopeSchema.safeParse(json);
  if (!envelope.success) {
    if (response.status === 401) throw new UserFacingError(describeStatus(40100, "Unauthorized"));
    throw new UserFacingError(`DataForSEO returned an unexpected response (HTTP ${response.status}).`);
  }

  const { data } = envelope;
  if (data.cost) await recordUsage({ provider: "dataforseo", operation, costUsd: data.cost });
  if (data.status_code !== OK) throw new UserFacingError(describeStatus(data.status_code, data.status_message));

  const first = data.tasks?.[0];
  if (!first) throw new UserFacingError("DataForSEO returned no result for this request.");
  if (first.status_code !== OK) throw new UserFacingError(describeStatus(first.status_code, first.status_message));

  return (first.result ?? []).map((item) => {
    const parsed = resultSchema.safeParse(item);
    if (!parsed.success) throw new Error(`Unexpected DataForSEO ${operation} result: ${parsed.error.message}`);
    return parsed.data;
  });
}

// ─── Shared shapes ──────────────────────────────────────────────────────────

const num = z.number().nullish();

const KeywordDataSchema = z.object({
  keyword: z.string(),
  keyword_info: z.object({ search_volume: num, cpc: num }).nullish(),
  keyword_properties: z.object({ keyword_difficulty: num }).nullish(),
  search_intent_info: z.object({ main_intent: z.string().nullish() }).nullish(),
});

const SerpElementSchema = z.object({ rank_group: num, url: z.string().nullish(), etv: num }).nullish();

export type KeywordMetrics = {
  keyword: string;
  searchVolume: number | null;
  difficulty: number | null;
  cpc: number | null;
  intent: string | null;
};

export type RankedKeyword = KeywordMetrics & {
  position: number | null;
  url: string | null;
  estimatedTraffic: number | null;
};

function toMetrics(data: z.infer<typeof KeywordDataSchema>): KeywordMetrics {
  return {
    keyword: data.keyword,
    searchVolume: data.keyword_info?.search_volume ?? null,
    difficulty: data.keyword_properties?.keyword_difficulty ?? null,
    cpc: data.keyword_info?.cpc ?? null,
    intent: data.search_intent_info?.main_intent ?? null,
  };
}

function toRanked(
  data: z.infer<typeof KeywordDataSchema>,
  element: z.infer<typeof SerpElementSchema>,
): RankedKeyword {
  return {
    ...toMetrics(data),
    position: element?.rank_group ?? null,
    url: element?.url ?? null,
    estimatedTraffic: element?.etv ?? null,
  };
}

function marketParams(market: Market): Record<string, unknown> {
  return { location_code: market.locationCode, language_code: market.languageCode };
}

// ─── Keyword research ───────────────────────────────────────────────────────

const KeywordListSchema = z.object({ items: z.array(KeywordDataSchema).nullish() });

/** Long-tail suggestions containing the seed + related ideas, merged and sorted by volume. */
export async function keywordIdeas(seed: string, market: Market, limit = 100): Promise<KeywordMetrics[]> {
  const shared = { ...marketParams(market), limit, order_by: ["keyword_info.search_volume,desc"] };
  const [suggestions, ideas] = await Promise.all([
    request("dataforseo_labs/google/keyword_suggestions/live", { ...shared, keyword: seed }, KeywordListSchema, "keyword_suggestions"),
    request("dataforseo_labs/google/keyword_ideas/live", { ...shared, keywords: [seed] }, KeywordListSchema, "keyword_ideas"),
  ]);

  const merged = new Map<string, KeywordMetrics>();
  for (const result of [...suggestions, ...ideas]) {
    for (const item of result.items ?? []) {
      const key = item.keyword.toLowerCase();
      if (!merged.has(key)) merged.set(key, toMetrics(item));
    }
  }
  return [...merged.values()].sort((a, b) => (b.searchVolume ?? -1) - (a.searchVolume ?? -1));
}

// ─── Competitors ────────────────────────────────────────────────────────────

const RankedKeywordsSchema = z.object({
  total_count: num,
  metrics: z.object({ organic: z.object({ etv: num, count: num }).nullish() }).nullish(),
  items: z
    .array(z.object({ keyword_data: KeywordDataSchema, ranked_serp_element: z.object({ serp_item: SerpElementSchema }).nullish() }))
    .nullish(),
});

export type DomainKeywords = {
  domain: string;
  totalKeywords: number | null;
  estimatedTraffic: number | null;
  keywords: RankedKeyword[];
};

/** The keywords a domain ranks for, biggest first, plus its estimated monthly organic traffic. */
export async function domainKeywords(domain: string, market: Market, limit = 100): Promise<DomainKeywords> {
  const [result] = await request(
    "dataforseo_labs/google/ranked_keywords/live",
    { ...marketParams(market), target: domain, limit, order_by: ["keyword_data.keyword_info.search_volume,desc"] },
    RankedKeywordsSchema,
    "ranked_keywords",
  );
  return {
    domain,
    totalKeywords: result?.metrics?.organic?.count ?? result?.total_count ?? null,
    estimatedTraffic: result?.metrics?.organic?.etv ?? null,
    keywords: (result?.items ?? []).map((item) => toRanked(item.keyword_data, item.ranked_serp_element?.serp_item)),
  };
}

const IntersectionSchema = z.object({
  items: z.array(z.object({ keyword_data: KeywordDataSchema, first_domain_serp_element: SerpElementSchema })).nullish(),
});

/** Keywords `competitor` ranks for and `ownDomain` doesn't: your content gap. */
export async function keywordGap(
  competitor: string,
  ownDomain: string,
  market: Market,
  limit = 100,
): Promise<RankedKeyword[]> {
  const [result] = await request(
    "dataforseo_labs/google/domain_intersection/live",
    {
      ...marketParams(market),
      target1: competitor,
      target2: ownDomain,
      intersections: false,
      limit,
      order_by: ["keyword_data.keyword_info.search_volume,desc"],
    },
    IntersectionSchema,
    "domain_intersection",
  );
  return (result?.items ?? []).map((item) => toRanked(item.keyword_data, item.first_domain_serp_element));
}

const CompetitorsSchema = z.object({
  items: z
    .array(
      z.object({
        domain: z.string(),
        avg_position: num,
        intersections: num,
        full_domain_metrics: z.object({ organic: z.object({ etv: num, count: num }).nullish() }).nullish(),
      }),
    )
    .nullish(),
});

export type CompetitorSuggestion = {
  domain: string;
  sharedKeywords: number | null;
  avgPosition: number | null;
  estimatedTraffic: number | null;
  totalKeywords: number | null;
};

/** Domains that compete with you for the same Google keywords. */
export async function discoverCompetitors(ownDomain: string, market: Market, limit = 20): Promise<CompetitorSuggestion[]> {
  const [result] = await request(
    "dataforseo_labs/google/competitors_domain/live",
    { ...marketParams(market), target: ownDomain, limit: limit + 1 },
    CompetitorsSchema,
    "competitors_domain",
  );
  return (result?.items ?? [])
    .filter((item) => item.domain.replace(/^www\./, "") !== ownDomain)
    .map((item) => ({
      domain: item.domain.replace(/^www\./, ""),
      sharedKeywords: item.intersections ?? null,
      avgPosition: item.avg_position ?? null,
      estimatedTraffic: item.full_domain_metrics?.organic?.etv ?? null,
      totalKeywords: item.full_domain_metrics?.organic?.count ?? null,
    }))
    .sort((a, b) => (b.sharedKeywords ?? 0) - (a.sharedKeywords ?? 0))
    .slice(0, limit);
}

// ─── Rank tracking ──────────────────────────────────────────────────────────

const SerpResultSchema = z.object({ items: z.array(z.record(z.string(), z.unknown())).nullish() });

/** Live Google check for one keyword: your position plus AI Overview / featured snippet status. */
export async function checkSerp(keyword: string, domain: string, market: Market, depth = 30): Promise<SerpCheck> {
  const [result] = await request(
    "serp/google/organic/live/advanced",
    { ...marketParams(market), keyword, device: "desktop", depth },
    SerpResultSchema,
    "serp_organic",
  );
  return analyzeSerpItems(result?.items ?? [], domain);
}

// ─── Account ────────────────────────────────────────────────────────────────

const UserDataSchema = z.object({ money: z.object({ balance: num }).nullish() });

export async function dataForSeoBalance(): Promise<number | null> {
  const [result] = await request("appendix/user_data", null, UserDataSchema, "user_data");
  return result?.money?.balance ?? null;
}
