import { analyzeHtml, type PageAnalysis } from "@/lib/seo/html";

const USER_AGENT = "Mozilla/5.0 (compatible; SEOStudioAudit/1.0)";
const MAX_HTML_BYTES = 3_000_000;
const SKIP_EXTENSIONS = /\.(?:jpe?g|png|gif|webp|avif|svg|ico|pdf|zip|gz|mp4|mp3|webm|css|js|json|xml|txt|woff2?)$/i;

export type FetchedPage = {
  url: string;
  finalUrl: string;
  /** 0 = unreachable (DNS, timeout, TLS…) */
  statusCode: number;
  html: string | null;
};

export async function fetchPage(url: string, timeoutMs = 20_000): Promise<FetchedPage> {
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml" },
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    const isHtml = (response.headers.get("content-type") ?? "").includes("html");
    let html: string | null = null;
    if (response.ok && isHtml) html = (await response.text()).slice(0, MAX_HTML_BYTES);
    else await response.body?.cancel();
    return { url, finalUrl: response.url || url, statusCode: response.status, html };
  } catch {
    return { url, finalUrl: url, statusCode: 0, html: null };
  }
}

/** Body of a text resource (robots.txt, sitemap.xml, llms.txt), or null if missing. */
export async function fetchText(url: string, timeoutMs = 15_000): Promise<string | null> {
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!response.ok) {
      await response.body?.cancel();
      return null;
    }
    return (await response.text()).slice(0, MAX_HTML_BYTES);
  } catch {
    return null;
  }
}

export function parseSitemap(xml: string): { pages: string[]; sitemaps: string[] } {
  const locations = [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/gi)].map((match) =>
    (match[1] ?? "").trim().replace(/&amp;/g, "&"),
  );
  return /<sitemapindex[\s>]/i.test(xml) ? { pages: [], sitemaps: locations } : { pages: locations, sitemaps: [] };
}

function hostOf(url: URL): string {
  return url.hostname.toLowerCase().replace(/^www\./, "");
}

/** Same site (www or not), http(s), no query string, not a file download. */
export function isCrawlableUrl(url: string, domain: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      hostOf(parsed) === domain &&
      parsed.search === "" &&
      !SKIP_EXTENSIONS.test(parsed.pathname)
    );
  } catch {
    return false;
  }
}

function normalizePageUrl(url: string): string {
  const parsed = new URL(url);
  parsed.hash = "";
  return parsed.href;
}

/** Page URLs listed in the sitemaps (follows sitemap indexes, max 10 sitemap files). */
export async function discoverFromSitemaps(sitemapUrls: string[], domain: string, limit: number): Promise<string[]> {
  const pages = new Set<string>();
  const queue = [...sitemapUrls];
  let fetched = 0;
  while (queue.length > 0 && pages.size < limit && fetched < 10) {
    const sitemapUrl = queue.shift() as string;
    fetched += 1;
    const xml = await fetchText(sitemapUrl);
    if (!xml) continue;
    const parsed = parseSitemap(xml);
    queue.push(...parsed.sitemaps);
    for (const page of parsed.pages) {
      if (pages.size >= limit) break;
      if (isCrawlableUrl(page, domain)) pages.add(normalizePageUrl(page));
    }
  }
  return [...pages];
}

export type CrawlResult = { page: FetchedPage; analysis: PageAnalysis | null };

/** Breadth-first crawl of up to `limit` pages, following internal links, `concurrency` at a time. */
export async function crawl(options: {
  startUrls: string[];
  domain: string;
  limit: number;
  concurrency?: number;
  onPage: (result: CrawlResult) => Promise<void>;
}): Promise<void> {
  const { domain, limit, onPage } = options;
  const concurrency = options.concurrency ?? 4;
  const seen = new Set<string>();
  const queue: string[] = [];

  const enqueue = (url: string): void => {
    if (seen.size >= limit || !isCrawlableUrl(url, domain)) return;
    const normalized = normalizePageUrl(url);
    if (seen.has(normalized)) return;
    seen.add(normalized);
    queue.push(normalized);
  };
  options.startUrls.forEach(enqueue);

  let active = 0;
  await new Promise<void>((resolve) => {
    const pump = (): void => {
      if (queue.length === 0 && active === 0) {
        resolve();
        return;
      }
      while (active < concurrency && queue.length > 0) {
        const url = queue.shift() as string;
        active += 1;
        void (async () => {
          try {
            const page = await fetchPage(url);
            const analysis = page.html ? analyzeHtml(page.html, page.finalUrl) : null;
            analysis?.links.forEach(enqueue);
            await onPage({ page, analysis });
          } catch (err) {
            console.error(`[crawl] ${url}`, err);
          } finally {
            active -= 1;
            pump();
          }
        })();
      }
    };
    pump();
  });
}
