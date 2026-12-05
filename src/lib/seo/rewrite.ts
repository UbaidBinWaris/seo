import { z } from "zod";
import { LANGUAGES } from "@/lib/markets";

export const RewriteSchema = z.object({
  metaTitle: z.string(),
  metaDescription: z.string(),
  h1: z.string(),
  bodyMarkdown: z.string(),
  faq: z.array(z.object({ question: z.string(), answer: z.string() })),
  changeSummary: z.array(z.string()),
});

export type RewriteOutput = z.infer<typeof RewriteSchema>;
export type FaqItem = RewriteOutput["faq"][number];

export function rewriteInstructions(site: {
  brandName: string;
  domain: string;
  description: string | null;
  languageCode: string;
}): string {
  const language = LANGUAGES.find((l) => l.code === site.languageCode)?.label ?? site.languageCode;
  return `You are a senior SEO editor. Rewrite the web page you are given so that it:
1. ranks in Google for the target keyword (SEO);
2. can be lifted straight into answer boxes, AI Overviews and voice answers (AEO);
3. is easy for AI assistants such as ChatGPT, Perplexity, Gemini and Claude to quote and cite (GEO).

Business: ${site.brandName} (${site.domain}).${site.description ? ` ${site.description}` : ""}
Write everything in ${language}.

Rules:
- Keep every fact, offer, price, name and claim from the original. Never invent statistics, prices, reviews, awards, credentials, dates or customer names. Where a specific fact would strengthen the page but isn't in the original, insert a placeholder such as [ADD: number of customers served] for the owner to fill in.
- Keep the owner's voice and the page's purpose. If the page sells something, it must still sell it.
- Open with a 40-60 word paragraph that directly answers the main question behind the target keyword, using the keyword naturally.
- Put the target keyword in the H1 and early in the opening paragraph. Use secondary keywords where they fit. Never stuff keywords.
- Structure the body with H2/H3 headings and phrase several of them as the questions people actually ask. Answer in the first sentence under each heading, then add detail.
- Keep paragraphs to 2-4 sentences. Use bullet lists, numbered steps or a comparison table when they make an answer clearer.
- State plainly, at least once, who ${site.brandName} is and what it does (for example "${site.brandName} is a … that helps … in …"), so AI assistants connect the brand with the topic.
- Write self-contained, quotable sentences: each key claim must still make sense when read on its own.
- bodyMarkdown is Markdown. It must not repeat the H1 and must not include the FAQ (the FAQ is returned separately).
- metaTitle: about 50-60 characters, includes the target keyword, makes people want to click.
- metaDescription: about 140-155 characters, includes the target keyword, ends with a reason to click.
- faq: 3-6 questions searchers really ask about this topic, each answered in 1-3 sentences, consistent with the page.
- changeSummary: 3-8 short bullets explaining what you changed and why, in plain language for someone who is not an SEO expert.`;
}

export function rewriteInput(page: {
  url: string | null;
  originalTitle: string | null;
  originalText: string;
  targetKeyword: string;
  secondaryKeywords: string[];
  ownerNotes: string;
}): string {
  return [
    `Target keyword: ${page.targetKeyword}`,
    `Secondary keywords: ${page.secondaryKeywords.length ? page.secondaryKeywords.join(", ") : "(none)"}`,
    page.url ? `Page URL: ${page.url}` : null,
    page.originalTitle ? `Original title: ${page.originalTitle}` : null,
    page.ownerNotes ? `Extra instructions from the owner: ${page.ownerNotes}` : null,
    "",
    "ORIGINAL PAGE CONTENT:",
    '"""',
    page.originalText,
    '"""',
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

/** FAQPage JSON-LD built in code (not by the model) so it is always valid. */
export function faqJsonLd(faq: readonly FaqItem[]): string {
  return JSON.stringify(
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faq.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: { "@type": "Answer", text: item.answer },
      })),
    },
    null,
    2,
  );
}
