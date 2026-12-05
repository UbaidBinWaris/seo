import type { JSX } from "react";
import { cn, formatDecimal } from "@/lib/utils";

/** Average Google position with the change since the previous check (lower is better). Changes under 0.5 are noise. */
export function PositionCell({ current, previous }: Readonly<{ current: number | null; previous: number | null }>): JSX.Element {
  if (current === null) return <span className="text-muted-foreground">Not shown</span>;
  const delta = previous === null ? null : Math.round((previous - current) * 10) / 10;
  return (
    <span className="inline-flex items-center gap-2 tabular-nums">
      {formatDecimal(current)}
      {delta !== null && Math.abs(delta) >= 0.5 ? (
        <span className={cn("text-xs", delta > 0 ? "text-success" : "text-danger")}>
          {delta > 0 ? `▲ ${formatDecimal(delta)}` : `▼ ${formatDecimal(Math.abs(delta))}`}
          <span className="sr-only">{delta > 0 ? "positions up" : "positions down"}</span>
        </span>
      ) : null}
    </span>
  );
}
