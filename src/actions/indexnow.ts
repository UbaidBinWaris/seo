"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { generateIndexNowKey, sitemapUrls, submitToIndexNow, verifyKeyFile } from "@/lib/integrations/indexnow";
import { fail, ok, toErrorMessage, type ActionResult } from "@/lib/result";

const settingsPath = (siteId: string): string => `/sites/${siteId}/settings`;

export async function createIndexNowKey(siteId: string): Promise<ActionResult<null>> {
  try {
    await db.site.update({ where: { id: siteId }, data: { indexNowKey: generateIndexNowKey() } });
    revalidatePath(settingsPath(siteId));
    return ok(null);
  } catch (err) {
    return fail(toErrorMessage(err, "createIndexNowKey"));
  }
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

/** Pages to send: the sitemap, or the pages the last audit found when there's no sitemap. */
async function pagesToSend(siteId: string, domain: string): Promise<string[]> {
  const fromSitemap = await sitemapUrls(domain);
  if (fromSitemap.length > 0) return fromSitemap;
  const audit = await db.job.findFirst({
    where: { siteId, type: "AUDIT", status: "SUCCEEDED" },
    orderBy: { createdAt: "desc" },
    select: { auditPages: { where: { statusCode: 200 }, select: { url: true } } },
  });
  return audit?.auditPages.map((p) => p.url) ?? [];
}

/** Tells Bing and the other IndexNow engines about every page in the sitemap. */
export async function sendPagesToIndexNow(siteId: string): Promise<ActionResult<{ sent: number }>> {
  try {
    const site = await db.site.findUnique({ where: { id: siteId } });
    if (!site) return fail("Site not found.");
    if (!site.indexNowKey) return fail("Create an IndexNow key first.");

    const pages = await pagesToSend(siteId, site.domain);
    // IndexNow takes one host per request: use the one the pages are on (www or not).
    const host = pages.map(hostOf).find((h): h is string => h !== null);
    if (!host) return fail("No pages found. Add a sitemap to your site or run a site audit first.");
    const sameHost = pages.filter((url) => hostOf(url) === host);

    await verifyKeyFile(host, site.indexNowKey);
    await submitToIndexNow(host, site.indexNowKey, sameHost);
    await db.researchQuery.create({
      data: { siteId, kind: "indexnow_submission", input: host, results: { sent: sameHost.length } },
    });
    revalidatePath(settingsPath(siteId));
    return ok({ sent: sameHost.length });
  } catch (err) {
    return fail(toErrorMessage(err, "sendPagesToIndexNow"));
  }
}
