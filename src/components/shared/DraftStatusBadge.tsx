import type { DraftStatus } from "@prisma/client";
import type { JSX } from "react";
import { Badge, type BadgeVariant } from "@/components/ui/badge";

export const DRAFT_STATUS: Record<DraftStatus, { label: string; variant: BadgeVariant }> = {
  DRAFT: { label: "To review", variant: "muted" },
  APPROVED: { label: "Approved", variant: "info" },
  PUBLISHED: { label: "Published", variant: "success" },
  REJECTED: { label: "Rejected", variant: "danger" },
};

export function DraftStatusBadge({ status }: Readonly<{ status: DraftStatus }>): JSX.Element {
  const { label, variant } = DRAFT_STATUS[status];
  return <Badge variant={variant}>{label}</Badge>;
}
