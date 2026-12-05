import { hostMatchesDomain, urlBelongsToDomain } from "@/lib/utils";

/** What one Google results page says about your site, for classic SEO and answer engines (AEO). */
export type SerpCheck = {
  position: number | null;
  url: string | null;
  hasAiOverview: boolean;
  citedInAiOverview: boolean;
  hasFeaturedSnippet: boolean;
  ownsFeaturedSnippet: boolean;
};

function belongsToDomain(value: string, domain: string): boolean {
  return value.includes("://") ? urlBelongsToDomain(value, domain) : hostMatchesDomain(value, domain);
}

/** Every `url` / `domain` string anywhere inside a SERP element (AI Overview references are nested). */
function collectLinks(value: unknown, out: string[] = [], depth = 0): string[] {
  if (depth > 8 || value === null || typeof value !== "object") return out;
  if (Array.isArray(value)) {
    for (const entry of value) collectLinks(entry, out, depth + 1);
    return out;
  }
  for (const [key, entry] of Object.entries(value)) {
    if ((key === "url" || key === "domain") && typeof entry === "string") out.push(entry);
    else collectLinks(entry, out, depth + 1);
  }
  return out;
}

/** Reads DataForSEO "organic/live/advanced" items. Position is the organic rank (rank_group). */
export function analyzeSerpItems(items: readonly Record<string, unknown>[], domain: string): SerpCheck {
  const check: SerpCheck = {
    position: null,
    url: null,
    hasAiOverview: false,
    citedInAiOverview: false,
    hasFeaturedSnippet: false,
    ownsFeaturedSnippet: false,
  };

  for (const item of items) {
    if (item.type === "organic" && check.position === null) {
      const url = typeof item.url === "string" ? item.url : null;
      const itemDomain = typeof item.domain === "string" ? item.domain : null;
      const ours = (url !== null && belongsToDomain(url, domain)) || (itemDomain !== null && belongsToDomain(itemDomain, domain));
      if (ours) {
        check.position = typeof item.rank_group === "number" ? item.rank_group : null;
        check.url = url;
      }
    } else if (item.type === "ai_overview") {
      check.hasAiOverview = true;
      if (collectLinks(item).some((link) => belongsToDomain(link, domain))) check.citedInAiOverview = true;
    } else if (item.type === "featured_snippet") {
      check.hasFeaturedSnippet = true;
      if (collectLinks(item).some((link) => belongsToDomain(link, domain))) check.ownsFeaturedSnippet = true;
    }
  }
  return check;
}
