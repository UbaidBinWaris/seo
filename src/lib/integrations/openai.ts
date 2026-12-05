import "server-only";
import OpenAI, { APIError } from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { z } from "zod";
import { env } from "@/lib/env";
import { UserFacingError } from "@/lib/errors";
import { recordUsage } from "@/lib/integrations/usage";

let client: OpenAI | undefined;

function getClient(): OpenAI {
  const apiKey = env().OPENAI_API_KEY;
  if (!apiKey) {
    throw new UserFacingError("OpenAI isn't connected. Add OPENAI_API_KEY to .env (see Setup).");
  }
  client ??= new OpenAI({ apiKey, timeout: 240_000, maxRetries: 2 });
  return client;
}

/** "fast" = cheap model for small jobs; "writer" = stronger model for page rewrites. */
export type ModelTier = "fast" | "writer";

function modelFor(tier: ModelTier): string {
  const config = env();
  return tier === "writer" ? config.OPENAI_WRITER_MODEL : config.OPENAI_MODEL;
}

function toUserFacing(err: unknown, model: string): unknown {
  if (err instanceof UserFacingError || !(err instanceof APIError)) return err;
  if (err.status === 401) {
    return new UserFacingError("OpenAI rejected the API key. Check OPENAI_API_KEY in .env.", { cause: err });
  }
  if (err.status === 429) {
    return new UserFacingError(
      "OpenAI says you hit a rate limit or ran out of credits. Check platform.openai.com → Billing, then try again.",
      { cause: err },
    );
  }
  if (err.status === 404 || (err.status === 400 && /model/i.test(err.message))) {
    return new UserFacingError(
      `OpenAI can't use the model "${model}" with your account. Change OPENAI_MODEL / OPENAI_WRITER_MODEL in .env.`,
      { cause: err },
    );
  }
  return new UserFacingError(`OpenAI error (${err.status ?? "network"}): ${err.message}`, { cause: err });
}

/** Ask for JSON that matches `schema` (OpenAI structured outputs) and get it back parsed. */
export async function generateStructured<S extends z.ZodType>(options: {
  schema: S;
  schemaName: string;
  instructions: string;
  input: string;
  tier?: ModelTier;
  operation: string;
}): Promise<{ output: z.infer<S>; model: string }> {
  const model = modelFor(options.tier ?? "fast");
  try {
    const response = await getClient().responses.parse({
      model,
      instructions: options.instructions,
      input: options.input,
      text: { format: zodTextFormat(options.schema, options.schemaName) },
    });
    await recordUsage({
      provider: "openai",
      operation: options.operation,
      inputTokens: response.usage?.input_tokens,
      outputTokens: response.usage?.output_tokens,
    });
    const output = response.output_parsed as z.infer<S> | null;
    if (output === null) throw new UserFacingError("The AI returned an empty answer. Try again.");
    return { output, model };
  } catch (err) {
    throw toUserFacing(err, model);
  }
}

export type Citation = { url: string; title: string };
export type WebAnswer = { text: string; citations: Citation[]; model: string };

/** Ask the question the way a person would ask ChatGPT with search on, and keep the sources it cites. */
export async function askWithWebSearch(
  question: string,
  options: { country?: string; operation: string },
): Promise<WebAnswer> {
  const model = modelFor("fast");
  try {
    const response = await getClient().responses.create({
      model,
      input: question,
      tools: [
        {
          type: "web_search",
          ...(options.country ? { user_location: { type: "approximate" as const, country: options.country } } : {}),
        },
      ],
    });
    await recordUsage({
      provider: "openai",
      operation: options.operation,
      inputTokens: response.usage?.input_tokens,
      outputTokens: response.usage?.output_tokens,
    });

    const seen = new Set<string>();
    const citations: Citation[] = [];
    for (const item of response.output) {
      if (item.type !== "message") continue;
      for (const part of item.content) {
        if (part.type !== "output_text") continue;
        for (const annotation of part.annotations) {
          if (annotation.type === "url_citation" && !seen.has(annotation.url)) {
            seen.add(annotation.url);
            citations.push({ url: annotation.url, title: annotation.title });
          }
        }
      }
    }
    return { text: response.output_text, citations, model };
  } catch (err) {
    throw toUserFacing(err, model);
  }
}
