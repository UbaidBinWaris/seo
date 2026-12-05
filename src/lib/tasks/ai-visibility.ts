import "server-only";
import { db } from "@/lib/db";
import { UserFacingError } from "@/lib/errors";
import { askWithWebSearch } from "@/lib/integrations/openai";
import { startJob } from "@/lib/jobs";
import { toErrorMessage } from "@/lib/result";
import { analyzeAiAnswer } from "@/lib/seo/ai-visibility";
import { mapWithConcurrency } from "@/lib/utils";

/**
 * AI answers vary from run to run, so each prompt is asked several times.
 * One answer is an anecdote; the mention *rate* across samples is the signal.
 */
export const SAMPLES_PER_PROMPT = 3;
export const AI_PROMPT_LIMIT = 50;

export async function startAiVisibilityRun(siteId: string): Promise<string> {
  const site = await db.site.findUnique({
    where: { id: siteId },
    include: {
      aiPrompts: { orderBy: { createdAt: "asc" }, take: AI_PROMPT_LIMIT },
      competitors: { select: { domain: true } },
    },
  });
  if (!site) throw new UserFacingError("Site not found.");
  if (site.aiPrompts.length === 0) throw new UserFacingError("Add at least one question first.");

  const runs = site.aiPrompts.flatMap((prompt) => Array.from({ length: SAMPLES_PER_PROMPT }, () => prompt));
  const brandNames = [site.brandName, ...site.brandAliases];
  const competitorDomains = site.competitors.map((c) => c.domain);

  return startJob({ siteId, type: "AI_VISIBILITY", total: runs.length }, async ({ jobId, setProgress }) => {
    const stats = { done: 0, failed: 0, lastError: null as string | null };
    await mapWithConcurrency(runs, 3, async (prompt) => {
      try {
        const answer = await askWithWebSearch(prompt.prompt, { country: site.country, operation: "ai_visibility" });
        const analysis = analyzeAiAnswer({
          text: answer.text,
          citations: answer.citations,
          brandNames,
          domain: site.domain,
          competitorDomains,
        });
        await db.aiCheck.create({
          data: { promptId: prompt.id, jobId, engine: "openai", model: answer.model, answer: answer.text, ...analysis },
        });
      } catch (err) {
        stats.failed += 1;
        stats.lastError = toErrorMessage(err, "ai-visibility");
      }
      stats.done += 1;
      await setProgress(stats.done);
    });
    if (stats.failed === runs.length) throw new UserFacingError(stats.lastError ?? "Every AI check failed.");
    return { answered: stats.done - stats.failed, failed: stats.failed, lastError: stats.lastError };
  });
}
