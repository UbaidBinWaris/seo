import type { ComponentProps, JSX } from "react";
import { cn } from "@/lib/utils";

/**
 * Scrolls horizontally on small screens instead of overflowing the page.
 * `relative` matters: without it, absolutely positioned children (every `sr-only` header) escape the scroll box
 * and widen the whole page on phones.
 */
export function Table({ className, ...props }: ComponentProps<"table">): JSX.Element {
  return (
    <div className="relative w-full overflow-x-auto rounded-md border border-border">
      <table className={cn("w-full caption-bottom text-sm", className)} {...props} />
    </div>
  );
}

export function THead({ className, ...props }: ComponentProps<"thead">): JSX.Element {
  return <thead className={cn("bg-field/60", className)} {...props} />;
}

export function TBody({ className, ...props }: ComponentProps<"tbody">): JSX.Element {
  return <tbody className={cn("[&_tr:last-child]:border-0", className)} {...props} />;
}

export function TR({ className, ...props }: ComponentProps<"tr">): JSX.Element {
  return <tr className={cn("border-b border-border transition-colors hover:bg-accent/50", className)} {...props} />;
}

export function TH({ className, ...props }: ComponentProps<"th">): JSX.Element {
  return (
    <th
      scope="col"
      className={cn("h-10 whitespace-nowrap px-4 text-left align-middle text-xs font-medium text-muted-foreground", className)}
      {...props}
    />
  );
}

export function TD({ className, ...props }: ComponentProps<"td">): JSX.Element {
  return <td className={cn("px-4 py-3 align-middle", className)} {...props} />;
}
