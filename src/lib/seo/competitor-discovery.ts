import type { CompetitorSuggestion } from "@/lib/research";
import { hostMatchesDomain, isValidDomain } from "@/lib/utils";

/** Two-part endings where the business name sits one label further left ("acme.co.uk", "acme.com.pk"). */
const SECOND_LEVEL = new Set([
  "co.uk", "org.uk", "ac.uk", "com.au", "net.au", "org.au", "com.pk", "net.pk", "org.pk", "co.in", "net.in",
  "com.sg", "com.sa", "co.nz", "co.za", "com.br", "com.mx", "co.jp", "com.tr", "com.eg", "co.ae",
]);

/** Sites AI answers cite for nearly everything. Useful sources, but not who you compete with. */
const GIANTS = new Set([
  "wikipedia", "wikihow", "youtube", "reddit", "quora", "medium", "amazon", "ebay", "etsy", "walmart", "aliexpress",
  "facebook", "instagram", "linkedin", "twitter", "x", "pinterest", "tiktok", "google", "apple", "microsoft", "bing",
  "yahoo", "github", "yelp", "tripadvisor", "forbes", "nytimes", "bbc", "cnn", "indeed", "glassdoor", "trustpilot",
]);

const NOT_A_TLD = new Set(["html", "htm", "php", "asp", "aspx", "js", "css", "json", "xml", "png", "jpg", "jpeg", "gif", "svg", "pdf", "txt"]);

/** "shop.blog.acme.co.uk" -> "acme.co.uk". Good enough for grouping, without the full public-suffix list. */
export function registrableDomain(host: string): string {
  const labels = host.toLowerCase().replace(/^www\./, "").replace(/\.$/, "").split(".");
  const take = labels.length >= 3 && SECOND_LEVEL.has(labels.slice(-2).join(".")) ? 3 : 2;
  return labels.slice(-take).join(".");
}

export function isGiantDomain(domain: string): boolean {
  return GIANTS.has(registrableDomain(domain).split(".")[0] ?? "");
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

/** Domains AI answers cite for your questions, most widely cited first. Skips your own site and giants. */
export function rankCitedDomains(
  checks: readonly { promptId: string; citedUrls: readonly string[] }[],
  ownDomain: string,
  limit = 12,
): CompetitorSuggestion[] {
  const stats = new Map<string, { citations: number; prompts: Set<string> }>();
  for (const check of checks) {
    for (const url of check.citedUrls) {
      const host = hostOf(url);
      if (!host || hostMatchesDomain(host, ownDomain)) continue;
      const domain = registrableDomain(host);
      if (isGiantDomain(domain)) continue;
      const entry = stats.get(domain) ?? { citations: 0, prompts: new Set<string>() };
      entry.citations += 1;
      entry.prompts.add(check.promptId);
      stats.set(domain, entry);
    }
  }
  return [...stats.entries()]
    .map(([domain, s]) => ({ domain, citations: s.citations, prompts: s.prompts.size, source: "ai_citations" as const }))
    .sort((a, b) => b.prompts - a.prompts || b.citations - a.citations || a.domain.localeCompare(b.domain))
    .slice(0, limit);
}

/** Website addresses mentioned in free text ("…try acme.com or https://www.rival.co.uk/shop…"). */
export function extractDomains(text: string): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(/\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}\b/gi)) {
    const host = match[0].toLowerCase();
    const tld = host.split(".").at(-1) ?? "";
    if (NOT_A_TLD.has(tld)) continue;
    const domain = registrableDomain(host);
    if (isValidDomain(domain)) found.add(domain);
  }
  return [...found];
}
