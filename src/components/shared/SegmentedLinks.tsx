import Link from "next/link";
import type { JSX } from "react";
import { cn } from "@/lib/utils";

/**
 * Segmented links for ?days=7|28|90 style filters. The selected option carries the aurora bar (the theme's
 * "where you are" marker) so it never depends on a subtle fill or colour change alone.
 */
export function SegmentedLinks({
  label,
  options,
}: Readonly<{
  label: string;
  options: { href: string; label: string; active: boolean }[];
}>): JSX.Element {
  return (
    <nav aria-label={label} className="inline-flex rounded-md border border-border bg-field p-0.5">
      {options.map((option) => (
        <Link
          key={option.href}
          href={option.href}
          aria-current={option.active ? "page" : undefined}
          className={cn(
            "relative inline-flex min-h-11 items-center whitespace-nowrap rounded px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-8",
            option.active
              ? "bg-accent font-semibold text-accent-foreground shadow-[inset_0_1px_0_0_hsl(0_0%_100%/0.06)]"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {option.active ? (
            <span aria-hidden className="absolute inset-x-2 bottom-0.5 h-0.5 rounded-full bg-gradient-to-r from-aurora-1 to-aurora-2" />
          ) : null}
          {option.label}
        </Link>
      ))}
    </nav>
  );
}
