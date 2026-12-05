import { CircleAlert, Info, Plug, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { JSX, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const tones = {
  danger: { box: "border-danger/30 bg-danger/5", icon: CircleAlert, iconClass: "text-danger", role: "alert" },
  warning: { box: "border-warning/30 bg-warning/5", icon: TriangleAlert, iconClass: "text-warning", role: "status" },
  info: { box: "border-link/30 bg-link/5", icon: Info, iconClass: "text-link", role: "note" },
} as const;

export function Callout({
  tone = "info",
  title,
  children,
  action,
  className,
}: {
  tone?: keyof typeof tones;
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}): JSX.Element {
  const { box, icon: Icon, iconClass, role } = tones[tone];
  return (
    <div
      role={role}
      className={cn("flex flex-col gap-3 rounded-lg border p-4 text-sm sm:flex-row sm:items-center sm:justify-between", box, className)}
    >
      <div className="flex items-start gap-3">
        <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", iconClass)} />
        <div className="min-w-0 space-y-1">
          {title ? <p className="font-medium">{title}</p> : null}
          {children ? <div className="text-muted-foreground [&_a]:text-link [&_a]:underline">{children}</div> : null}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/** Shown instead of a feature when the API it needs isn't configured yet. */
export function IntegrationNotice({ service, children }: { service: string; children?: ReactNode }): JSX.Element {
  return (
    <div
      role="status"
      className="flex flex-col gap-3 rounded-lg border border-warning/30 bg-warning/5 p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <Plug aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
        <p>
          <span className="font-medium">{service} isn&apos;t connected.</span>{" "}
          <span className="text-muted-foreground">{children}</span>
        </p>
      </div>
      <Button asChild variant="outline" size="sm">
        <Link href="/setup">Open setup guide</Link>
      </Button>
    </div>
  );
}
