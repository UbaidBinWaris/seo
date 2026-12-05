import { TrendingDown, TrendingUp } from "lucide-react";
import type { JSX } from "react";
import { cn } from "@/lib/utils";

/** Shown when there's no data yet: muted so six empty cards don't outshine everything else on the page. */
const EMPTY_VALUE = "—";

/**
 * `change` is a percent vs the previous period. `lowerIsBetter` flips the colour for metrics
 * like average position, where going down is good. `kind="text"` is for values that aren't numbers
 * (a domain, a date): smaller, and allowed to wrap anywhere so long domains never overflow the card.
 */
export function StatCard({
  label,
  value,
  change,
  lowerIsBetter = false,
  hint,
  kind = "number",
}: Readonly<{
  label: string;
  value: string;
  change?: number | null;
  lowerIsBetter?: boolean;
  hint?: string;
  kind?: "number" | "text";
}>): JSX.Element {
  const hasChange = change !== null && change !== undefined && Number.isFinite(change);
  const improved = hasChange && (lowerIsBetter ? change < 0 : change > 0);
  const Icon = hasChange && change < 0 ? TrendingDown : TrendingUp;

  return (
    // h-full + mt-auto: values in a grid row line up along the bottom even when one label wraps to two lines.
    <div className="surface flex h-full flex-col rounded-lg border border-border bg-card p-6">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <div className="mt-auto pt-2">
        <p
          className={cn(
            "font-display font-semibold tracking-tight",
            kind === "text" ? "text-xl [overflow-wrap:anywhere]" : "text-3xl",
            value === EMPTY_VALUE && "text-muted-foreground",
          )}
        >
          {value}
        </p>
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
    </div>
  );
}
