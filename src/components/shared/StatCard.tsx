import { TrendingDown, TrendingUp } from "lucide-react";
import type { JSX } from "react";
import { cn } from "@/lib/utils";

/**
 * `change` is a percent vs the previous period. `lowerIsBetter` flips the colour for metrics
 * like average position, where going down is good.
 */
export function StatCard({
  label,
  value,
  change,
  lowerIsBetter = false,
  hint,
}: {
  label: string;
  value: string;
  change?: number | null;
  lowerIsBetter?: boolean;
  hint?: string;
}): JSX.Element {
  const hasChange = change !== null && change !== undefined && Number.isFinite(change);
  const improved = hasChange && (lowerIsBetter ? change < 0 : change > 0);
  const Icon = hasChange && change < 0 ? TrendingDown : TrendingUp;

  return (
    <div className="rounded-lg border border-border bg-card p-6">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums">{value}</p>
      {hasChange ? (
        <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
          <Icon aria-hidden className={cn("size-3", improved ? "text-success" : "text-danger")} />
          <span className={improved ? "text-success" : "text-danger"}>
            {change > 0 ? "+" : ""}
            {change.toFixed(1)}%
          </span>
          <span>vs previous period</span>
        </p>
      ) : hint ? (
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
