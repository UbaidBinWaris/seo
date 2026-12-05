import type { JSX } from "react";
import { cn } from "@/lib/utils";

/** Google position with a change arrow vs the previous check (lower is better). */
export function PositionCell({ current, previous }: { current: number | null; previous: number | null }): JSX.Element {
  if (current === null) return <span className="text-muted-foreground">Not in top 30</span>;
  const delta = previous === null ? null : previous - current;
  return (
    <span className="inline-flex items-center gap-2 tabular-nums">
      {current}
      {delta !== null && delta !== 0 ? (
        <span className={cn("text-xs", delta > 0 ? "text-success" : "text-danger")}>
          {delta > 0 ? `▲ ${delta}` : `▼ ${Math.abs(delta)}`}
          <span className="sr-only">{delta > 0 ? "positions up" : "positions down"}</span>
        </span>
      ) : null}
    </span>
  );
}
