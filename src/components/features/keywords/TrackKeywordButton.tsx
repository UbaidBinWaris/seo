"use client";

import { Check, LoaderCircle, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition, type JSX } from "react";
import { toast } from "sonner";
import { saveKeywords } from "@/actions/keywords";
import { Button } from "@/components/ui/button";

/** One-click "start tracking this search" for a Search Console query. */
export function TrackKeywordButton({
  siteId,
  keyword,
  tracked,
}: {
  siteId: string;
  keyword: string;
  tracked: boolean;
}): JSX.Element {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  if (tracked) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-success">
        <Check aria-hidden className="size-4" /> Tracked
      </span>
    );
  }

  function track(): void {
    startTransition(async () => {
      const result = await saveKeywords(
        siteId,
        [{ keyword, searchVolume: null, difficulty: null, cpc: null, intent: null }],
        "SEARCH_CONSOLE",
      );
      if (result.error !== null) {
        toast.error(result.error);
        return;
      }
      toast.success(`Tracking "${keyword}"`);
      router.refresh();
    });
  }

  return (
    <Button type="button" variant="ghost" size="sm" onClick={track} disabled={pending} aria-label={`Track keyword ${keyword}`}>
      {pending ? <LoaderCircle aria-hidden className="animate-spin" /> : <Plus aria-hidden />}
      Track
    </Button>
  );
}
