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

/** Keyword difficulty 0-100: how hard it is to reach page 1. */
export function DifficultyBadge({ difficulty }: { difficulty: number | null }): JSX.Element {
  if (difficulty === null) return <span className="text-muted-foreground">—</span>;
  const [label, variant]: [string, BadgeVariant] =
    difficulty < 30 ? ["Easy", "success"] : difficulty < 60 ? ["Medium", "warning"] : ["Hard", "danger"];
  return (
    <Badge variant={variant}>
      <span className="tabular-nums">{difficulty}</span> {label}
    </Badge>
  );
}
