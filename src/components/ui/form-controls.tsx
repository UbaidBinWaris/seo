import type { ComponentProps, JSX, ReactNode } from "react";
import { cn } from "@/lib/utils";

const controlBase =
  "w-full rounded-md border border-input bg-field px-3 text-base text-foreground shadow-[inset_0_1px_2px_0_hsl(230_70%_2%/0.5)] transition-colors placeholder:text-muted-foreground hover:border-ring/70 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/65 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger md:text-sm";

export function Input({ className, ...props }: ComponentProps<"input">): JSX.Element {
  return <input className={cn(controlBase, "h-11 md:h-9", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">): JSX.Element {
  return <textarea className={cn(controlBase, "min-h-24 py-2", className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">): JSX.Element {
  return <select className={cn(controlBase, "h-11 md:h-9", className)} {...props} />;
}

export function Label({ className, ...props }: ComponentProps<"label">): JSX.Element {
  return <label className={cn("text-sm font-medium leading-snug", className)} {...props} />;
}

/** Label + control + hint/error, wired for screen readers via `${id}-hint` / `${id}-error`. */
export function Field({
  id,
  label,
  hint,
  error,
  children,
  className,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
  className?: string;
}): JSX.Element {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** aria props for a control inside <Field>. */
export function fieldAria(id: string, error?: string, hasHint = false): Record<string, string | boolean | undefined> {
  return {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : hasHint ? `${id}-hint` : undefined,
  };
}
