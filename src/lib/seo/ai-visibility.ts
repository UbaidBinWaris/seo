import { urlBelongsToDomain } from "@/lib/utils";

export type AiAnswerAnalysis = {
  /** Your brand name, an alias, or your domain appears in the answer text */
  brandMentioned: boolean;
  /** The answer links to a page on your site as a source */
  siteCited: boolean;
  competitorsMentioned: string[];
  citedUrls: string[];
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whole-word, case-insensitive, Unicode-aware match ("Acme" matches "Acme's", not "Acmeville"). */
export function mentions(text: string, name: string): boolean {
  const term = name.trim();
  if (term.length < 2) return false;
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`, "iu").test(text);
}

/** "acme-tools.co.uk" -> ["acme-tools", "acme tools"]: how a domain shows up as a name in prose. */
function domainNames(domain: string): string[] {
  const label = domain.split(".")[0] ?? "";
  if (label.length < 4) return []; // short labels ("go", "abc") cause false matches
  return label.includes("-") ? [label, label.replace(/-/g, " ")] : [label];
}

export function analyzeAiAnswer(input: {
  text: string;
  citations: readonly { url: string }[];
  brandNames: readonly string[];
  domain: string;
  competitorDomains: readonly string[];
}): AiAnswerAnalysis {
  const citedUrls = [...new Set(input.citations.map((c) => c.url))];
  const citesDomain = (domain: string): boolean => citedUrls.some((url) => urlBelongsToDomain(url, domain));

  const brandMentioned =
    input.brandNames.some((name) => mentions(input.text, name)) || mentions(input.text, input.domain);

  const competitorsMentioned = input.competitorDomains.filter(
    (domain) =>
      citesDomain(domain) ||
      mentions(input.text, domain) ||
      domainNames(domain).some((name) => mentions(input.text, name)),
  );

  return { brandMentioned, siteCited: citesDomain(input.domain), competitorsMentioned, citedUrls };
}

export type VisibilitySummary = { total: number; mentionRate: number | null; citationRate: number | null };

export function summarizeVisibility(checks: readonly { brandMentioned: boolean; siteCited: boolean }[]): VisibilitySummary {
  if (checks.length === 0) return { total: 0, mentionRate: null, citationRate: null };
  return {
    total: checks.length,
    mentionRate: checks.filter((c) => c.brandMentioned).length / checks.length,
    citationRate: checks.filter((c) => c.siteCited).length / checks.length,
  };
}
