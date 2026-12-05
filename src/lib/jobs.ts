import "server-only";
import type { JobType, Prisma } from "@prisma/client";
import { after } from "next/server";
import { db } from "@/lib/db";
import { UserFacingError } from "@/lib/errors";
import { toErrorMessage } from "@/lib/result";
import { formatDateTime } from "@/lib/utils";
import type { JobView } from "@/components/shared/JobProgress";

export type JobContext = {
  jobId: string;
  setProgress: (progress: number, total?: number) => Promise<void>;
};

/** Does the work; may return job-level findings stored on Job.meta. */
export type JobWork = (context: JobContext) => Promise<Prisma.InputJsonValue | undefined>;

/** A RUNNING job older than this was cut off (server restart) and is marked failed. */
const STALE_AFTER_MS = 2 * 60 * 60 * 1000;

/**
 * Creates the job row, then runs `work` after the response is sent (Next.js `after`),
 * so the page can show progress instead of waiting. Returns the job id.
 */
export async function startJob(
  params: { siteId: string; type: JobType; total: number },
  work: JobWork,
): Promise<string> {
  const { siteId, type, total } = params;
  await db.job.updateMany({
    where: { siteId, type, status: "RUNNING", createdAt: { lt: new Date(Date.now() - STALE_AFTER_MS) } },
    data: { status: "FAILED", error: "Stopped: it ran too long or the server restarted.", finishedAt: new Date() },
  });

  const running = await db.job.findFirst({ where: { siteId, type, status: "RUNNING" }, select: { id: true } });
  if (running) throw new UserFacingError("This task is already running. Wait for it to finish.");

  const job = await db.job.create({ data: { siteId, type, total }, select: { id: true } });
  after(() => runJob(job.id, work));
  return job.id;
}

async function runJob(jobId: string, work: JobWork): Promise<void> {
  const context: JobContext = {
    jobId,
    setProgress: async (progress, total) => {
      await db.job.update({ where: { id: jobId }, data: { progress, ...(total === undefined ? {} : { total }) } });
    },
  };
  try {
    const meta = await work(context);
    await db.job.update({
      where: { id: jobId },
      data: { status: "SUCCEEDED", finishedAt: new Date(), ...(meta === undefined ? {} : { meta }) },
    });
  } catch (err) {
    const message = toErrorMessage(err, `job ${jobId}`);
    await db.job
      .update({ where: { id: jobId }, data: { status: "FAILED", error: message, finishedAt: new Date() } })
      .catch((updateErr: unknown) => console.error(`[job ${jobId}] could not record failure`, updateErr));
  }
}

/** Latest job of a type for a site, shaped for <JobProgress>. */
export async function latestJobView(siteId: string, type: JobType): Promise<JobView | null> {
  const job = await db.job.findFirst({ where: { siteId, type }, orderBy: { createdAt: "desc" } });
  if (!job) return null;
  return {
    status: job.status,
    progress: job.progress,
    total: job.total,
    error: job.error,
    finishedLabel: job.finishedAt ? formatDateTime(job.finishedAt) : null,
  };
}
