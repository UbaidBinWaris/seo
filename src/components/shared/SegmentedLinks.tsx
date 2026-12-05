import Link from "next/link";
import type { JSX } from "react";
import { cn } from "@/lib/utils";

/** Segmented links for ?days=7|28|90 style filters. */
export function SegmentedLinks({
  label,
  options,
}: {
  label: string;
  options: { href: string; label: string; active: boolean }[];
}): JSX.Element {
  return (
    <nav aria-label={label} className="inline-flex rounded-md border border-border p-0.5">
      {options.map((option) => (
        <Link
          key={option.href}
          href={option.href}
          aria-current={option.active ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center rounded px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-8",
            option.active ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {option.label}
        </Link>
      ))}
    </nav>
  );
}
