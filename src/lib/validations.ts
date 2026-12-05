import { z } from "zod";
import { LANGUAGES, MARKETS } from "@/lib/markets";
import { isValidDomain, normalizeDomain } from "@/lib/utils";

/** Shared by forms (client) and server actions, so both validate identically. */

export const DomainSchema = z
  .string()
  .trim()
  .min(1, "Enter a website address")
  .refine((value) => {
    try {
      return isValidDomain(normalizeDomain(value));
    } catch {
      return false;
    }
  }, "Enter a valid address like example.com");

export const SiteFormSchema = z.object({
  name: z.string().trim().min(1, "Give the site a name").max(80, "Keep the name under 80 characters"),
  domain: DomainSchema,
  brandName: z.string().trim().min(1, "Enter your brand or business name").max(80),
  brandAliases: z.string().trim().max(300, "Keep this under 300 characters"),
  description: z.string().trim().max(600, "Keep the description under 600 characters"),
  country: z.string().refine((v) => MARKETS.some((m) => m.country === v), "Pick a country"),
  languageCode: z.string().refine((v) => LANGUAGES.some((l) => l.code === v), "Pick a language"),
  gscProperty: z.string().trim().max(300),
  ga4PropertyId: z.string().trim().regex(/^\d*$/, "The GA4 property ID is a number like 123456789"),
});
export type SiteFormValues = z.infer<typeof SiteFormSchema>;

export const KeywordSeedSchema = z.object({
  seed: z.string().trim().min(2, "Enter a topic or keyword").max(80, "Keep it under 80 characters"),
});
export type KeywordSeedValues = z.infer<typeof KeywordSeedSchema>;

/** What gets saved when you track a keyword. searchVolume = monthly Bing searches. */
export const KeywordMetricsSchema = z.object({
  keyword: z.string().trim().min(1).max(200),
  searchVolume: z.number().int().nonnegative().nullable(),
  intent: z.string().max(40).nullable(),
});
export type KeywordMetrics = z.infer<typeof KeywordMetricsSchema>;

const optionalUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch {
      return false;
    }
  }, "Enter a full URL starting with https://");

export const RewriteFormSchema = z
  .object({
    url: optionalUrl,
    pastedText: z.string().max(60_000, "That's too long; paste one page at a time"),
    targetKeyword: z.string().trim().min(2, "Enter the keyword this page should rank for").max(120),
    secondaryKeywords: z.string().max(500),
    notes: z.string().max(1000),
  })
  .refine((v) => v.url.length > 0 || v.pastedText.trim().length > 0, {
    message: "Enter the page URL or paste its text",
    path: ["url"],
  });
export type RewriteFormValues = z.infer<typeof RewriteFormSchema>;

export const AiPromptsFormSchema = z.object({
  prompts: z.string().trim().min(5, "Write at least one question"),
});
export type AiPromptsFormValues = z.infer<typeof AiPromptsFormSchema>;

export const IdSchema = z.string().min(1).max(64);
