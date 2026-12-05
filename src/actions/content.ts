"use server";

import type { DraftStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { generateStructured } from "@/lib/integrations/openai";
import { fail, ok, toErrorMessage, type ActionResult } from "@/lib/result";
import { fetchPage } from "@/lib/seo/crawler";
import { extractMainContent } from "@/lib/seo/html";
import { faqJsonLd, rewriteInput, rewriteInstructions, RewriteSchema } from "@/lib/seo/rewrite";
import { splitList, urlBelongsToDomain } from "@/lib/utils";
import { RewriteFormSchema, type RewriteFormValues } from "@/lib/validations";

const MIN_TEXT_LENGTH = 200;
const contentPath = (siteId: string): string => `/sites/${siteId}/content`;

/** Fetches (or takes pasted) page text, asks the writer model for an SEO/AEO/GEO rewrite, saves it as a draft. */
export async function createRewrite(siteId: string, values: RewriteFormValues): Promise<ActionResult<{ draftId: string }>> {
  const parsed = RewriteFormSchema.safeParse(values);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the form and try again.");
  const input = parsed.data;

  try {
    const site = await db.site.findUnique({ where: { id: siteId } });
    if (!site) return fail("Site not found.");

    const url = input.url || null;
    let originalTitle: string | null = null;
    let originalText = input.pastedText.trim();

    if (url) {
      // Only your own pages: keeps the server from being used to fetch arbitrary addresses.
      if (!urlBelongsToDomain(url, site.domain)) return fail(`That URL isn't on ${site.domain}.`);
      if (!originalText) {
        const page = await fetchPage(url);
        if (!page.html) {
          return fail(page.statusCode === 0 ? "Couldn't reach that page." : `That page returned HTTP ${page.statusCode}.`);
        }
        const content = extractMainContent(page.html);
        originalTitle = content.title;
        originalText = content.text;
      }
    }
    if (originalText.length < MIN_TEXT_LENGTH) {
      return fail("There isn't enough text to rewrite. Paste the page's text instead.");
    }

    const secondaryKeywords = splitList(input.secondaryKeywords);
    const { output, model } = await generateStructured({
      schema: RewriteSchema,
      schemaName: "page_rewrite",
      tier: "writer",
      operation: "rewrite",
      instructions: rewriteInstructions(site),
      input: rewriteInput({
        url,
        originalTitle,
        originalText,
        targetKeyword: input.targetKeyword,
        secondaryKeywords,
        ownerNotes: input.notes.trim(),
      }),
    });

    const draft = await db.contentDraft.create({
      data: {
        siteId,
        url,
        targetKeyword: input.targetKeyword,
        secondaryKeywords,
        originalTitle,
        originalText,
        metaTitle: output.metaTitle,
        metaDescription: output.metaDescription,
        h1: output.h1,
        body: output.bodyMarkdown,
        faq: output.faq,
        jsonLd: faqJsonLd(output.faq),
        changeSummary: output.changeSummary,
        model,
      },
      select: { id: true },
    });
    revalidatePath(contentPath(siteId));
    return ok({ draftId: draft.id });
  } catch (err) {
    return fail(toErrorMessage(err, "createRewrite"));
  }
}

const StatusSchema = z.enum(["DRAFT", "APPROVED", "REJECTED", "PUBLISHED"]);

export async function setDraftStatus(siteId: string, draftId: string, status: DraftStatus): Promise<ActionResult<null>> {
  const parsed = StatusSchema.safeParse(status);
  if (!parsed.success) return fail("Unknown status.");
  try {
    await db.contentDraft.updateMany({ where: { id: draftId, siteId }, data: { status: parsed.data } });
    revalidatePath(contentPath(siteId), "layout");
    return ok(null);
  } catch (err) {
    return fail(toErrorMessage(err, "setDraftStatus"));
  }
}

export async function deleteDraft(siteId: string, draftId: string): Promise<ActionResult<null>> {
  try {
    await db.contentDraft.deleteMany({ where: { id: draftId, siteId } });
    revalidatePath(contentPath(siteId));
    return ok(null);
  } catch (err) {
    return fail(toErrorMessage(err, "deleteDraft"));
  }
}
