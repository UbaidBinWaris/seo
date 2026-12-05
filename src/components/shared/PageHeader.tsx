import type { JSX, ReactNode } from "react";

/**
 * Title, description and page actions. The row wraps instead of squeezing: when the text column would drop
 * below ~26rem (a tablet next to the sidebar), the actions move under the title.
 */
export function PageHeader({
  title,
  description,
  actions,
}: Readonly<{
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}>): JSX.Element {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pb-8">
      <div className="min-w-0 flex-1 basis-[26rem]">
        <h1 className="font-display text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
        {description ? <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
