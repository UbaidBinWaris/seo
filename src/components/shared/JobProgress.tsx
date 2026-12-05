"use client";

import { useRouter } from "next/navigation";
import { useEffect, type JSX } from "react";
import { Callout } from "@/components/shared/Callout";

export type JobView = {
  status: "RUNNING" | "SUCCEEDED" | "FAILED";
  progress: number;
  total: number;
  error: string | null;
  /** Pre-formatted on the server to avoid timezone hydration mismatches */
  finishedLabel: string | null;
};

const POLL_MS = 3000;

/** Shows a running job's progress and refreshes server data every few seconds until it ends. */
export function JobProgress({ job, label }: { job: JobView | null; label: string }): JSX.Element | null {
  const router = useRouter();
  const running = job?.status === "RUNNING";

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => router.refresh(), POLL_MS);
    return () => clearInterval(timer);
  }, [running, router]);

  if (!job) return null;

  if (job.status === "FAILED") {
    return (
      <Callout tone="danger" title={`${label} failed`} className="mb-6">
        {job.error ?? "Unknown error."}
      </Callout>
    );
  }

  if (job.status === "SUCCEEDED") {
    return job.finishedLabel ? (
      <p className="mb-6 text-xs text-muted-foreground">
        Last {label.toLowerCase()} finished {job.finishedLabel}.
      </p>
    ) : null;
  }

  const percent = job.total > 0 ? Math.min(100, Math.round((job.progress / job.total) * 100)) : 0;
  return (
    <div className="surface mb-6 rounded-lg border border-border bg-card p-4" aria-live="polite">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">{label} running…</span>
        <span className="tabular-nums text-muted-foreground">
          {job.progress} of {job.total}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={`${label} progress`}
        aria-valuemin={0}
        aria-valuemax={job.total}
        aria-valuenow={job.progress}
        className="mt-3 h-2 overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-aurora-1 to-aurora-2 transition-[width] duration-200"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">You can leave this page; it keeps running in the background.</p>
    </div>
  );
}
