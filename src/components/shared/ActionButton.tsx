"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useTransition, type JSX, type ReactNode } from "react";
import { toast } from "sonner";
import { Button, type ButtonProps } from "@/components/ui/button";
import type { ActionResult } from "@/lib/result";

type ActionButtonProps = Omit<ButtonProps, "onClick" | "asChild"> & {
  /** A server action, usually pre-bound in the server component: `runAudit.bind(null, site.id)` */
  action: () => Promise<ActionResult<unknown>>;
  successMessage?: string;
  pendingLabel?: string;
};

/** Warnings an action returns alongside success, e.g. one data source that didn't answer. */
export function notesOf(data: unknown): string[] {
  if (typeof data !== "object" || data === null || !("notes" in data) || !Array.isArray(data.notes)) return [];
  return data.notes.filter((note): note is string => typeof note === "string");
}

/** Runs a server action with a pending state and toast feedback, then refreshes the page data. */
export function ActionButton({
  action,
  successMessage,
  pendingLabel,
  children,
  disabled,
  ...buttonProps
}: ActionButtonProps): JSX.Element {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function run(): void {
    startTransition(async () => {
      const result = await action();
      if (result.error !== null) {
        toast.error(result.error);
        return;
      }
      if (successMessage) toast.success(successMessage);
      for (const note of notesOf(result.data)) toast.warning(note);
      router.refresh();
    });
  }

  return (
    <Button type="button" {...buttonProps} onClick={run} disabled={pending || disabled} aria-busy={pending}>
      {pending ? (
        <>
          <LoaderCircle aria-hidden className="animate-spin" />
          {pendingLabel ?? children}
        </>
      ) : (
        children
      )}
    </Button>
  );
}

/** Destructive action behind a native <dialog> confirmation (focus-trapped, Esc closes). */
export function ConfirmActionButton({
  action,
  title,
  description,
  confirmLabel,
  successMessage,
  redirectTo,
  children,
  variant = "outline",
  size = "sm",
  className,
  "aria-label": ariaLabel,
}: {
  action: () => Promise<ActionResult<unknown>>;
  title: string;
  description: string;
  confirmLabel: string;
  successMessage?: string;
  redirectTo?: string;
  children: ReactNode;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  /** Extra classes for the trigger, e.g. a red outline for a quieter destructive action */
  className?: string;
  "aria-label"?: string;
}): JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function confirm(): void {
    startTransition(async () => {
      const result = await action();
      if (result.error !== null) {
        toast.error(result.error);
        return;
      }
      dialogRef.current?.close();
      if (successMessage) toast.success(successMessage);
      if (redirectTo) router.push(redirectTo);
      else router.refresh();
    });
  }

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        className={className}
        aria-haspopup="dialog"
        aria-label={ariaLabel}
        onClick={() => dialogRef.current?.showModal()}
      >
        {children}
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="surface m-auto w-[calc(100%-2rem)] max-w-md rounded-lg border border-border bg-card p-6 text-foreground backdrop:bg-[hsl(225_46%_3%/0.75)] backdrop:backdrop-blur-sm"
      >
        <h2 id={titleId} className="text-lg font-semibold">
          {title}
        </h2>
        <p id={descriptionId} className="mt-2 text-sm text-muted-foreground">
          {description}
        </p>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={() => dialogRef.current?.close()} disabled={pending}>
            Cancel
          </Button>
          <Button type="button" variant="destructive" onClick={confirm} disabled={pending} aria-busy={pending}>
            {pending ? <LoaderCircle aria-hidden className="animate-spin" /> : null}
            {confirmLabel}
          </Button>
        </div>
      </dialog>
    </>
  );
}
