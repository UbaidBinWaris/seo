import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { integrationState } from "@/lib/integrations/status";
import { toErrorMessage } from "@/lib/result";
import { startAiVisibilityRun } from "@/lib/tasks/ai-visibility";
import { startRankCheck } from "@/lib/tasks/rank-check";

/**
 * Scheduled checks. Call with `Authorization: Bearer <CRON_SECRET>`:
 *   POST /api/cron?task=all | rank-check | ai-visibility
 * Starts background jobs for every site and returns right away; results show up in the app.
 */

const TASKS = ["all", "rank-check", "ai-visibility"] as const;
type Task = (typeof TASKS)[number];

type JobOutcome = { site: string; task: Exclude<Task, "all">; jobId: string | null; skipped: string | null };

/** Hashing first gives equal-length buffers, so the comparison is constant-time whatever the input length. */
function secretMatches(provided: string, expected: string): boolean {
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

function bearerToken(request: NextRequest): string | null {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1]?.trim() ?? null;
}

async function start(
  site: { id: string; domain: string },
  task: JobOutcome["task"],
  run: (siteId: string) => Promise<string>,
): Promise<JobOutcome> {
  try {
    return { site: site.domain, task, jobId: await run(site.id), skipped: null };
  } catch (err) {
    return { site: site.domain, task, jobId: null, skipped: toErrorMessage(err, `cron:${task}`) };
  }
}

async function handle(request: NextRequest): Promise<NextResponse> {
  const secret = env().CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ data: null, error: "Scheduled checks are off: set CRON_SECRET in .env." }, { status: 503 });
  }
  const token = bearerToken(request);
  if (!token || !secretMatches(token, secret)) {
    return NextResponse.json({ data: null, error: "Unauthorized" }, { status: 401 });
  }

  const taskParam = request.nextUrl.searchParams.get("task") ?? "all";
  const task = TASKS.find((t) => t === taskParam);
  if (!task) {
    return NextResponse.json({ data: null, error: `Unknown task. Use one of: ${TASKS.join(", ")}.` }, { status: 400 });
  }

  const integrations = integrationState();
  const sites = await db.site.findMany({
    select: { id: true, domain: true, gscProperty: true, _count: { select: { keywords: true, aiPrompts: true } } },
  });

  const outcomes: Promise<JobOutcome>[] = [];
  for (const site of sites) {
    if ((task === "all" || task === "rank-check") && integrations.google && site.gscProperty && site._count.keywords > 0) {
      outcomes.push(start(site, "rank-check", startRankCheck));
    }
    if ((task === "all" || task === "ai-visibility") && integrations.openai && site._count.aiPrompts > 0) {
      outcomes.push(start(site, "ai-visibility", startAiVisibilityRun));
    }
  }
  const results = await Promise.all(outcomes);

  return NextResponse.json({
    data: results,
    error: null,
    meta: { sites: sites.length, started: results.filter((r) => r.jobId).length, task },
  });
}

export const POST = handle;
// Some schedulers can only send GET; the bearer secret still protects it.
export const GET = handle;
