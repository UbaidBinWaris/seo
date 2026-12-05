import "server-only";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { JWT } from "google-auth-library";
import { z } from "zod";
import { memo } from "@/lib/cache";
import { env } from "@/lib/env";
import { UserFacingError } from "@/lib/errors";

const SCOPES = [
  "https://www.googleapis.com/auth/webmasters.readonly",
  "https://www.googleapis.com/auth/analytics.readonly",
];

const ServiceAccountSchema = z.object({
  client_email: z.email(),
  private_key: z.string().min(1),
});

type ServiceAccount = z.infer<typeof ServiceAccountSchema>;

/** Reads the service-account key from GOOGLE_SERVICE_ACCOUNT_JSON or GOOGLE_SERVICE_ACCOUNT_FILE. null = not set up. */
export function loadServiceAccount(): ServiceAccount | null {
  const config = env();
  let raw: string | undefined;

  if (config.GOOGLE_SERVICE_ACCOUNT_JSON) {
    const value = config.GOOGLE_SERVICE_ACCOUNT_JSON.trim();
    raw = value.startsWith("{") ? value : Buffer.from(value, "base64").toString("utf8");
  } else if (config.GOOGLE_SERVICE_ACCOUNT_FILE) {
    const file = path.resolve(/* turbopackIgnore: true */ process.cwd(), config.GOOGLE_SERVICE_ACCOUNT_FILE);
    if (!existsSync(file)) return null;
    raw = readFileSync(file, "utf8");
  }
  if (!raw) return null;

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (err) {
    throw new UserFacingError("The Google service-account key isn't valid JSON. Download it again from Google Cloud.", {
      cause: err,
    });
  }
  const parsed = ServiceAccountSchema.safeParse(json);
  if (!parsed.success) {
    throw new UserFacingError("The Google service-account key is missing client_email or private_key.");
  }
  return parsed.data;
}

export type GoogleConnection = { connected: boolean; email: string | null; problem: string | null };

export function googleConnection(): GoogleConnection {
  try {
    const account = loadServiceAccount();
    return { connected: account !== null, email: account?.client_email ?? null, problem: null };
  } catch (err) {
    return { connected: false, email: null, problem: err instanceof Error ? err.message : String(err) };
  }
}

let jwt: JWT | undefined;

async function accessToken(): Promise<{ token: string; email: string }> {
  const account = loadServiceAccount();
  if (!account) {
    throw new UserFacingError("Google isn't connected. Add your service-account key (see Setup).");
  }
  jwt ??= new JWT({ email: account.client_email, key: account.private_key, scopes: SCOPES });
  try {
    const { token } = await jwt.getAccessToken();
    if (!token) throw new Error("empty token");
    return { token, email: account.client_email };
  } catch (err) {
    jwt = undefined;
    throw new UserFacingError(
      "Google refused the service-account key. Make sure the key is current and your computer's clock is correct.",
      { cause: err },
    );
  }
}

const GoogleErrorSchema = z.object({ error: z.object({ message: z.string() }) });

async function googleRequest<T>(
  url: string,
  schema: z.ZodType<T>,
  what: string,
  body?: unknown,
): Promise<T> {
  const { token, email } = await accessToken();
  let response: Response;
  try {
    response = await fetch(url, {
      method: body === undefined ? "GET" : "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
    });
  } catch (err) {
    throw new UserFacingError(`Couldn't reach ${what}. Check your internet connection.`, { cause: err });
  }

  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = GoogleErrorSchema.safeParse(json).data?.error.message ?? response.statusText;
    if (response.status === 403) {
      throw new UserFacingError(
        `${what}: access denied. Add ${email} as a user on this property, and make sure the API is enabled in Google Cloud. Google said: ${message}`,
      );
    }
    throw new UserFacingError(`${what} request failed (${response.status}): ${message}`);
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new Error(`Unexpected ${what} response: ${parsed.error.message}`);
  return parsed.data;
}

// ─── Search Console ─────────────────────────────────────────────────────────

const GscRowSchema = z.object({
  keys: z.array(z.string()).default([]),
  clicks: z.number(),
  impressions: z.number(),
  ctr: z.number(),
  position: z.number(),
});
const GscResponseSchema = z.object({ rows: z.array(GscRowSchema).default([]) });

export type GscRow = z.infer<typeof GscRowSchema>;
export type GscDimension = "query" | "page" | "date" | "country" | "device";

const HALF_HOUR = 30 * 60 * 1000;

export function searchAnalytics(
  property: string,
  options: { startDate: string; endDate: string; dimensions?: GscDimension[]; rowLimit?: number },
): Promise<GscRow[]> {
  return memo(`gsc:${property}:${JSON.stringify(options)}`, HALF_HOUR, async () => {
    const data = await googleRequest(
      `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/searchAnalytics/query`,
      GscResponseSchema,
      "Search Console",
      {
        startDate: options.startDate,
        endDate: options.endDate,
        dimensions: options.dimensions ?? [],
        rowLimit: options.rowLimit ?? 1000,
      },
    );
    return data.rows;
  });
}

const GscSitesSchema = z.object({
  siteEntry: z.array(z.object({ siteUrl: z.string(), permissionLevel: z.string() })).default([]),
});

/** Properties the service account has been added to. */
export async function listSearchConsoleProperties(): Promise<{ siteUrl: string; permissionLevel: string }[]> {
  const data = await googleRequest(
    "https://searchconsole.googleapis.com/webmasters/v3/sites",
    GscSitesSchema,
    "Search Console",
  );
  return data.siteEntry;
}

// ─── Google Analytics 4 ─────────────────────────────────────────────────────

const Ga4ResponseSchema = z.object({
  rows: z
    .array(
      z.object({
        dimensionValues: z.array(z.object({ value: z.string() })).default([]),
        metricValues: z.array(z.object({ value: z.string() })).default([]),
      }),
    )
    .default([]),
});

export type Ga4Row = { dimensions: string[]; metrics: number[] };

/** Thin wrapper over GA4 runReport. `request` is the GA4 Data API request body. */
export function runGa4Report(propertyId: string, request: Record<string, unknown>): Promise<Ga4Row[]> {
  return memo(`ga4:${propertyId}:${JSON.stringify(request)}`, HALF_HOUR, async () => {
    const data = await googleRequest(
      `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:runReport`,
      Ga4ResponseSchema,
      "Google Analytics",
      request,
    );
    return data.rows.map((row) => ({
      dimensions: row.dimensionValues.map((d) => d.value),
      metrics: row.metricValues.map((m) => Number(m.value)),
    }));
  });
}
