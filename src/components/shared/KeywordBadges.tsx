import type { JSX } from "react";
import { Badge, type BadgeVariant } from "@/components/ui/badge";

/** Search intent in plain words: what the searcher wants to do. */
const INTENTS: Record<string, { label: string; variant: BadgeVariant }> = {
  transactional: { label: "Buying", variant: "success" },
  commercial: { label: "Comparing", variant: "warning" },
  informational: { label: "Learning", variant: "info" },
  navigational: { label: "Finding a site", variant: "muted" },
};

export function IntentBadge({ intent }: { intent: string | null }): JSX.Element {
  if (!intent) return <span className="text-muted-foreground">—</span>;
  const match = INTENTS[intent] ?? { label: intent, variant: "muted" as const };
  return <Badge variant={match.variant}>{match.label}</Badge>;
}

/** Bing search trend, last 4 weeks vs the 4 before. Small changes are noise, so only ±20% or more shows. */
export function TrendBadge({ trend }: Readonly<{ trend: number | null }>): JSX.Element | null {
  if (trend === null || Math.abs(trend) < 20) return null;
  const rising = trend > 0;
  return (
    <Badge variant={rising ? "success" : "danger"}>
      <span aria-hidden>{rising ? "▲" : "▼"}</span>
      <span className="tabular-nums">{Math.abs(trend)}%</span>
      <span className="sr-only">{rising ? "more searches than last month" : "fewer searches than last month"}</span>
    </Badge>
  );
}
