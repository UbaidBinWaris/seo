import type { CSSProperties, JSX } from "react";
import { cn } from "@/lib/utils";

/**
 * The mark: a search lens drawn in the aurora gradient, with a spark inside for AI answers.
 * `id` keeps the SVG gradient id unique when the mark appears more than once on a page.
 */
export function BrandMark({ id, className }: Readonly<{ id: string; className?: string }>): JSX.Element {
  const gradient = `${id}-aurora`;
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-6 shrink-0", className)}>
      <defs>
        <linearGradient id={gradient} x1="6" y1="5" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="hsl(var(--aurora-1))" />
          <stop offset="1" stopColor="hsl(var(--aurora-2))" />
        </linearGradient>
      </defs>
      <circle cx="14" cy="14" r="8.5" fill="none" stroke={`url(#${gradient})`} strokeWidth="3" />
      <path d="M20.5 20.5 27 27" stroke={`url(#${gradient})`} strokeWidth="3.25" strokeLinecap="round" />
      <path d="M14 9.75c.45 2.2 1.55 3.3 3.75 3.75-2.2.45-3.3 1.55-3.75 3.75-.45-2.2-1.55-3.3-3.75-3.75 2.2-.45 3.3-1.55 3.75-3.75Z" fill="hsl(var(--foreground))" />
    </svg>
  );
}

/**
 * The still glow behind page titles. Its parent needs `relative isolate`.
 * `full` fills the screen and gathers the glow behind centered content (login, 404).
 */
export function Aurora({ strength = 1, full = false }: Readonly<{ strength?: number; full?: boolean }>): JSX.Element {
  const style = strength === 1 ? undefined : ({ "--aurora-strength": strength } as CSSProperties);
  return <div aria-hidden className={cn("aurora", full && "aurora-full")} style={style} />;
}
