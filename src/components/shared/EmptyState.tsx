import type { LucideIcon } from "lucide-react";
import type { JSX, ReactNode } from "react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  level = 3,
}: Readonly<{
  icon: LucideIcon;
  title: string;
  description: ReactNode;
  action?: ReactNode;
  /** 2 when the empty state sits directly under the page title (no card heading above it), so headings never skip a level */
  level?: 2 | 3;
}>): JSX.Element {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
      <div className="rounded-full bg-gradient-to-b from-aurora-1/20 to-aurora-2/5 p-4 ring-1 ring-inset ring-aurora-1/25">
        <Icon aria-hidden className="size-8 text-link" />
      </div>
      <Heading className="mt-4 text-sm font-semibold">{title}</Heading>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
