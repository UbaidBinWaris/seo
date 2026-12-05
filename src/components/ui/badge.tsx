import type { JSX, ReactNode } from "react";
import { cn } from "@/lib/utils";

const variants = {
  success: "border-success/20 bg-success/10 text-success",
  warning: "border-warning/20 bg-warning/10 text-warning",
  danger: "border-danger/20 bg-danger/10 text-danger",
  info: "border-link/20 bg-link/10 text-link",
  muted: "border-border bg-muted text-muted-foreground",
} as const;

export type BadgeVariant = keyof typeof variants;

export function Badge({
  variant = "muted",
  children,
  className,
}: {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}): JSX.Element {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium",
        variants[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}
