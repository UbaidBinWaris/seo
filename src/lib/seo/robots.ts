/**
 * Crawlers that decide whether search engines and AI assistants can read your site.
 * "search" bots power answers with live citations; blocking them hides you from that engine.
 * "training" bots only collect data for future models; blocking them is a business choice.
 */
export const AI_CRAWLERS = [
  { agent: "Googlebot", owner: "Google Search, AI Overviews, and AI Mode", purpose: "search" },
  { agent: "Bingbot", owner: "Bing, Copilot, and ChatGPT search results", purpose: "search" },
  { agent: "OAI-SearchBot", owner: "ChatGPT search", purpose: "search" },
  { agent: "ChatGPT-User", owner: "ChatGPT opening a page for a user", purpose: "search" },
  { agent: "PerplexityBot", owner: "Perplexity search", purpose: "search" },
  { agent: "Perplexity-User", owner: "Perplexity opening a page for a user", purpose: "search" },
  { agent: "Claude-SearchBot", owner: "Claude search", purpose: "search" },
  { agent: "Claude-User", owner: "Claude opening a page for a user", purpose: "search" },
  { agent: "Applebot", owner: "Siri and Spotlight suggestions", purpose: "search" },
  { agent: "DuckAssistBot", owner: "DuckDuckGo AI answers", purpose: "search" },
  { agent: "GPTBot", owner: "OpenAI model training", purpose: "training" },
  { agent: "ClaudeBot", owner: "Anthropic model training", purpose: "training" },
  { agent: "Google-Extended", owner: "Gemini model training (doesn't affect Google Search)", purpose: "training" },
  { agent: "Applebot-Extended", owner: "Apple Intelligence model training", purpose: "training" },
  { agent: "Meta-ExternalAgent", owner: "Meta AI model training", purpose: "training" },
  { agent: "CCBot", owner: "Common Crawl, a dataset many AI models train on", purpose: "training" },
] as const;

export type CrawlerPurpose = (typeof AI_CRAWLERS)[number]["purpose"];

export type RobotsGroup = { agents: string[]; allow: string[]; disallow: string[] };
export type ParsedRobots = { groups: RobotsGroup[]; sitemaps: string[] };

export function parseRobots(text: string): ParsedRobots {
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];
  let current: RobotsGroup | null = null;
  let lastWasAgent = false;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (field === "sitemap") {
      if (value) sitemaps.push(value);
      continue;
    }
    if (field === "user-agent") {
      // Consecutive user-agent lines share one group; a user-agent after rules starts a new group.
      if (!current || !lastWasAgent) {
        current = { agents: [], allow: [], disallow: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (field === "disallow" && value) current.disallow.push(value);
    if (field === "allow" && value) current.allow.push(value);
  }
  return { groups, sitemaps };
}

/** True when robots.txt blocks `agent` from the whole site (`Disallow: /` without `Allow: /`). */
export function isFullyBlocked(robots: ParsedRobots, agent: string): boolean {
  const name = agent.toLowerCase();
  const specific = robots.groups.filter((g) => g.agents.includes(name));
  const applicable = specific.length > 0 ? specific : robots.groups.filter((g) => g.agents.includes("*"));
  return applicable.some((g) => g.disallow.includes("/") && !g.allow.includes("/"));
}
