import "server-only";
import { randomBytes } from "node:crypto";
import { UserFacingError } from "@/lib/errors";
import { discoverFromSitemaps, fetchText } from "@/lib/seo/crawler";
import { parseRobots } from "@/lib/seo/robots";

/**
 * IndexNow: tell Bing (and Yandex, Seznam, Naver) the moment pages change, instead of waiting for a
 * crawl. Bing's index feeds Copilot and ChatGPT search, so fresh pages can show up in AI answers sooner.
 * Free. Proof of ownership is a text file on your site, named after the key, containing the key.
 */

const ENDPOINT = "https://api.indexnow.org/indexnow";
/** IndexNow's limit per request. */
export const INDEXNOW_URL_LIMIT = 10_000;

export function generateIndexNowKey(): string {
  return randomBytes(16).toString("hex");
}

export function keyFileUrl(host: string, key: string): string {
  return `https://${host}/${key}.txt`;
}

/** The site's page URLs from its sitemaps (robots.txt Sitemap lines, else /sitemap.xml). */
export async function sitemapUrls(domain: string): Promise<string[]> {
  const robots = await fetchText(`https://${domain}/robots.txt`);
  const listed = robots ? parseRobots(robots).sitemaps : [];
  return discoverFromSitemaps(listed.length > 0 ? listed : [`https://${domain}/sitemap.xml`], domain, INDEXNOW_URL_LIMIT);
}

/** Checks the key file is live and holds exactly the key, so the submission won't be rejected. */
export async function verifyKeyFile(host: string, key: string): Promise<void> {
  const body = await fetchText(keyFileUrl(host, key));
  if (body?.trim() !== key) {
    throw new UserFacingError(
      `${keyFileUrl(host, key)} ${body === null ? "wasn't found" : "doesn't contain just the key"}. Upload that file to your website first.`,
    );
  }
}

const STATUS_MESSAGES: Record<number, string> = {
  400: "IndexNow rejected the request as malformed.",
  403: "IndexNow couldn't confirm the key. Check the key file is reachable and contains only the key.",
  422: "IndexNow says some addresses don't belong to this site or don't match the key.",
  429: "IndexNow says too many requests. Try again later.",
};

/** Sends up to 10,000 URLs, all on one host. */
export async function submitToIndexNow(host: string, key: string, urls: readonly string[]): Promise<void> {
  let response: Response;
  try {
    response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host, key, keyLocation: keyFileUrl(host, key), urlList: urls.slice(0, INDEXNOW_URL_LIMIT) }),
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
    });
  } catch (err) {
    throw new UserFacingError("Couldn't reach IndexNow. Check the server's internet connection.", { cause: err });
  }
  await response.body?.cancel();
  if (response.status === 200 || response.status === 202) return;
  throw new UserFacingError(STATUS_MESSAGES[response.status] ?? `IndexNow answered with HTTP ${response.status}.`);
}
