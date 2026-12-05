import type { ComponentProps, JSX, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: ComponentProps<"section">): JSX.Element {
  return <section className={cn("surface rounded-lg border border-border bg-card", className)} {...props} />;
}

export function CardHeader({
  title,
  description,
  actions,
  className,
  level = 2,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  /** Heading level, so cards nested under a section heading keep the outline correct */
  level?: 2 | 3;
}): JSX.Element {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <div className={cn("flex flex-col gap-4 p-6 pb-4 sm:flex-row sm:items-start sm:justify-between", className)}>
      <div className="min-w-0">
        <Heading className="text-lg font-semibold">{title}</Heading>
        {description ? <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function CardContent({ className, ...props }: ComponentProps<"div">): JSX.Element {
  return <div className={cn("p-6 pt-0", className)} {...props} />;
}
