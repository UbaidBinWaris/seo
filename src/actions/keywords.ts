"use server";

import type { KeywordSource } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { generateStructured } from "@/lib/integrations/openai";
import { researchKeywordIdeas } from "@/lib/keyword-research";
import { fail, ok, toErrorMessage, type ActionResult } from "@/lib/result";
import { classifyIntent } from "@/lib/seo/intent";
import { startRankCheck } from "@/lib/tasks/rank-check";
import { KeywordMetricsSchema, KeywordSeedSchema, type KeywordMetrics } from "@/lib/validations";

const keywordsPath = (siteId: string): string => `/sites/${siteId}/keywords`;

export async function researchKeywords(
  siteId: string,
  seed: string,
): Promise<ActionResult<{ researchId: string; count: number; notes: string[] }>> {
  const parsed = KeywordSeedSchema.safeParse({ seed });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Enter a topic.");
  try {
    const site = await db.site.findUnique({ where: { id: siteId } });
    if (!site) return fail("Site not found.");
    const { ideas, notes } = await researchKeywordIdeas(site, parsed.data.seed);
    const research = await db.researchQuery.create({
      data: { siteId, kind: "keyword_ideas", input: parsed.data.seed, results: ideas },
      select: { id: true },
    });
    revalidatePath(keywordsPath(siteId));
    return ok({ researchId: research.id, count: ideas.length, notes });
  } catch (err) {
    return fail(toErrorMessage(err, "researchKeywords"));
  }
}

const SaveSourceSchema = z.enum(["RESEARCH", "COMPETITOR", "SEARCH_CONSOLE", "MANUAL"]);

export async function saveKeywords(
  siteId: string,
  items: KeywordMetrics[],
  source: KeywordSource,
): Promise<ActionResult<{ saved: number }>> {
  const parsedItems = z.array(KeywordMetricsSchema).min(1, "Select at least one keyword").max(500).safeParse(items);
  const parsedSource = SaveSourceSchema.safeParse(source);
  if (!parsedItems.success) return fail(parsedItems.error.issues[0]?.message ?? "Nothing to save.");
  if (!parsedSource.success) return fail("Unknown keyword source.");
  try {
    await db.$transaction(
      parsedItems.data.map((item) => {
        const keyword = item.keyword.toLowerCase();
        // Keywords added by hand or from Search Console get the same free intent guess as research results.
        const metrics = { searchVolume: item.searchVolume ?? undefined, intent: item.intent ?? classifyIntent(keyword) ?? undefined };
        return db.keyword.upsert({
          where: { siteId_keyword: { siteId, keyword } },
          create: { siteId, keyword, source: parsedSource.data, ...metrics },
          update: metrics,
        });
      }),
    );
    revalidatePath(`/sites/${siteId}`, "layout");
    return ok({ saved: parsedItems.data.length });
  } catch (err) {
    return fail(toErrorMessage(err, "saveKeywords"));
  }
}

export async function addKeyword(siteId: string, keyword: string): Promise<ActionResult<{ saved: number }>> {
  const value = keyword.trim();
  if (value.length < 2) return fail("Enter a keyword.");
  return saveKeywords(siteId, [{ keyword: value, searchVolume: null, intent: null }], "MANUAL");
}

export async function deleteKeyword(siteId: string, keywordId: string): Promise<ActionResult<null>> {
  try {
    await db.keyword.deleteMany({ where: { id: keywordId, siteId } });
    revalidatePath(keywordsPath(siteId));
    return ok(null);
  } catch (err) {
    return fail(toErrorMessage(err, "deleteKeyword"));
  }
}

export async function checkRankings(siteId: string): Promise<ActionResult<{ jobId: string }>> {
  try {
    const jobId = await startRankCheck(siteId);
    revalidatePath(keywordsPath(siteId));
    return ok({ jobId });
  } catch (err) {
    return fail(toErrorMessage(err, "checkRankings"));
  }
}

const ClusterSchema = z.object({
  groups: z.array(z.object({ topic: z.string(), keywords: z.array(z.string()) })),
});

/** Groups saved keywords into topics one page could target together. */
export async function groupKeywordsIntoTopics(siteId: string): Promise<ActionResult<{ topics: number }>> {
  try {
    const keywords = await db.keyword.findMany({
      where: { siteId },
      select: { keyword: true },
      orderBy: { searchVolume: { sort: "desc", nulls: "last" } },
      take: 300,
    });
    if (keywords.length < 3) return fail("Save at least 3 keywords first.");

    const { output } = await generateStructured({
      schema: ClusterSchema,
      schemaName: "keyword_topics",
      operation: "keyword_clustering",
      instructions:
        "Group search keywords into topics. Keywords belong in the same group only if one web page could satisfy all of them (same search intent). Topic names are 2-4 plain words. Every keyword appears in exactly one group, spelled exactly as given.",
      input: keywords.map((k) => k.keyword).join("\n"),
    });

    await db.$transaction(
      output.groups.map((group) =>
        db.keyword.updateMany({
          where: { siteId, keyword: { in: group.keywords.map((k) => k.toLowerCase()) } },
          data: { cluster: group.topic },
        }),
      ),
    );
    revalidatePath(keywordsPath(siteId));
    return ok({ topics: output.groups.length });
  } catch (err) {
    return fail(toErrorMessage(err, "groupKeywordsIntoTopics"));
  }
}
