"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { generateStructured } from "@/lib/integrations/openai";
import { marketLabel } from "@/lib/markets";
import { fail, ok, toErrorMessage, type ActionResult } from "@/lib/result";
import { AI_PROMPT_LIMIT, startAiVisibilityRun } from "@/lib/tasks/ai-visibility";

const aiPath = (siteId: string): string => `/sites/${siteId}/ai-visibility`;

export async function addAiPrompts(siteId: string, text: string): Promise<ActionResult<{ added: number }>> {
  const prompts = [...new Set(text.split("\n").map((line) => line.trim()).filter((line) => line.length >= 5))];
  if (prompts.length === 0) return fail("Write at least one question (one per line).");
  if (prompts.some((p) => p.length > 300)) return fail("Keep each question under 300 characters.");
  try {
    const existing = await db.aiPrompt.count({ where: { siteId } });
    if (existing + prompts.length > AI_PROMPT_LIMIT) {
      return fail(`You can track up to ${AI_PROMPT_LIMIT} questions per site. Remove some first.`);
    }
    const result = await db.aiPrompt.createMany({
      data: prompts.map((prompt) => ({ siteId, prompt })),
      skipDuplicates: true,
    });
    revalidatePath(aiPath(siteId));
    return ok({ added: result.count });
  } catch (err) {
    return fail(toErrorMessage(err, "addAiPrompts"));
  }
}

const SuggestionsSchema = z.object({ questions: z.array(z.string()) });

/** Drafts realistic customer questions to track. Returned for review, not saved. */
export async function suggestAiPrompts(siteId: string): Promise<ActionResult<{ prompts: string[] }>> {
  try {
    const site = await db.site.findUnique({
      where: { id: siteId },
      include: { keywords: { select: { keyword: true }, orderBy: { searchVolume: { sort: "desc", nulls: "last" } }, take: 30 } },
    });
    if (!site) return fail("Site not found.");

    const { output } = await generateStructured({
      schema: SuggestionsSchema,
      schemaName: "customer_questions",
      operation: "suggest_ai_prompts",
      instructions:
        "Write 10 questions that real potential customers would type into ChatGPT or Perplexity while looking for what this business offers. Never mention the business by name: the point is to learn whether the AI recommends it unprompted. Mix 'best X for Y' recommendation questions, comparisons, how-to questions, cost questions, and location-specific questions when the business is local. Each question under 20 words, in the business's language.",
      input: [
        `Business: ${site.brandName} (${site.domain})`,
        site.description ? `What it does: ${site.description}` : null,
        `Market: ${marketLabel(site.country)}, language: ${site.languageCode}`,
        site.keywords.length ? `Keywords it targets: ${site.keywords.map((k) => k.keyword).join(", ")}` : null,
      ]
        .filter(Boolean)
        .join("\n"),
    });
    return ok({ prompts: output.questions.map((q) => q.trim()).filter(Boolean) });
  } catch (err) {
    return fail(toErrorMessage(err, "suggestAiPrompts"));
  }
}

export async function deleteAiPrompt(siteId: string, promptId: string): Promise<ActionResult<null>> {
  try {
    await db.aiPrompt.deleteMany({ where: { id: promptId, siteId } });
    revalidatePath(aiPath(siteId));
    return ok(null);
  } catch (err) {
    return fail(toErrorMessage(err, "deleteAiPrompt"));
  }
}

export async function runAiVisibility(siteId: string): Promise<ActionResult<{ jobId: string }>> {
  try {
    const jobId = await startAiVisibilityRun(siteId);
    revalidatePath(aiPath(siteId));
    return ok({ jobId });
  } catch (err) {
    return fail(toErrorMessage(err, "runAiVisibility"));
  }
}
