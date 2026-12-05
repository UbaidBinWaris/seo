import type { JSX } from "react";
import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }): JSX.Element {
  return <div aria-hidden className={cn("animate-pulse rounded bg-muted", className)} />;
}
