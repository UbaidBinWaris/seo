import "server-only";
import { z } from "zod";

const blankToUndefined = (value: unknown): unknown =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalString = z.preprocess(blankToUndefined, z.string().trim().optional());
const stringWithDefault = (fallback: string) => z.preprocess(blankToUndefined, z.string().trim().default(fallback));

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1, "is missing"),
  APP_PASSWORD: z.string().min(8, "must be at least 8 characters"),
  SESSION_SECRET: z.string().min(32, "must be at least 32 characters"),
  CRON_SECRET: optionalString,
  OPENAI_API_KEY: optionalString,
  OPENAI_MODEL: stringWithDefault("gpt-5-mini"),
  OPENAI_WRITER_MODEL: stringWithDefault("gpt-5"),
  GOOGLE_SERVICE_ACCOUNT_FILE: optionalString,
  GOOGLE_SERVICE_ACCOUNT_JSON: optionalString,
  DATAFORSEO_LOGIN: optionalString,
  DATAFORSEO_PASSWORD: optionalString,
  PAGESPEED_API_KEY: optionalString,
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | undefined;

/** Validated server environment. Read lazily so `next build` works without a .env file. */
export function env(): Env {
  if (cached) return cached;
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`).join("; ");
    throw new Error(`Invalid .env configuration: ${details}. Compare your .env with .env.example.`);
  }
  cached = parsed.data;
  return cached;
}
