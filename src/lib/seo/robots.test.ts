import { describe, expect, it } from "vitest";
import { isFullyBlocked, parseRobots } from "./robots";

describe("parseRobots", () => {
  it("groups consecutive user-agents, collects sitemaps, ignores comments", () => {
    const robots = parseRobots(
      ["User-agent: GPTBot", "User-agent: ClaudeBot  # training", "Disallow: /", "", "User-agent: *", "Disallow: /admin", "Sitemap: https://example.com/sitemap.xml"].join("\n"),
    );
    expect(robots.groups).toEqual([
      { agents: ["gptbot", "claudebot"], allow: [], disallow: ["/"] },
      { agents: ["*"], allow: [], disallow: ["/admin"] },
    ]);
    expect(robots.sitemaps).toEqual(["https://example.com/sitemap.xml"]);
  });

  it("treats an empty Disallow as allowing everything", () => {
    expect(parseRobots("User-agent: *\nDisallow:").groups[0]?.disallow).toEqual([]);
  });
});

describe("isFullyBlocked", () => {
  it("blocks named bots and leaves others alone", () => {
    const robots = parseRobots("User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow: /private");
    expect(isFullyBlocked(robots, "GPTBot")).toBe(true);
    expect(isFullyBlocked(robots, "OAI-SearchBot")).toBe(false);
  });

  it("falls back to the * group when a bot has no group of its own", () => {
    expect(isFullyBlocked(parseRobots("User-agent: *\nDisallow: /"), "PerplexityBot")).toBe(true);
  });

  it("uses the bot's own group instead of * when both exist", () => {
    const robots = parseRobots("User-agent: *\nDisallow: /\n\nUser-agent: Googlebot\nDisallow: /tmp");
    expect(isFullyBlocked(robots, "Googlebot")).toBe(false);
  });

  it("is not blocked when Allow: / overrides Disallow: /", () => {
    expect(isFullyBlocked(parseRobots("User-agent: *\nDisallow: /\nAllow: /"), "Bingbot")).toBe(false);
  });

  it("is not blocked with no robots.txt", () => {
    expect(isFullyBlocked(parseRobots(""), "Googlebot")).toBe(false);
  });
});
