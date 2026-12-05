"use client";

import { LoaderCircle, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type JSX } from "react";
import { toast } from "sonner";
import { saveKeywords } from "@/actions/keywords";
import { DifficultyBadge, IntentBadge } from "@/components/shared/KeywordBadges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import type { KeywordMetrics } from "@/lib/integrations/dataforseo";
import { scoreKeywordOpportunity } from "@/lib/seo/scoring";
import { formatNumber } from "@/lib/utils";

export type PickerRow = KeywordMetrics & {
  position?: number | null;
  estimatedTraffic?: number | null;
};

/** Research results with checkboxes: pick keywords and save them for tracking. */
export function KeywordPickerTable({
  siteId,
  rows,
  source,
  savedKeywords,
  showCompetitorRanking = false,
}: {
  siteId: string;
  rows: PickerRow[];
  source: "RESEARCH" | "COMPETITOR";
  savedKeywords: string[];
  showCompetitorRanking?: boolean;
}): JSX.Element {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const saved = useMemo(() => new Set(savedKeywords), [savedKeywords]);

  const scored = useMemo(
    () =>
      rows
        .map((row) => ({ ...row, score: scoreKeywordOpportunity({ ...row, currentPosition: null }) }))
        .sort((a, b) => b.score - a.score),
    [rows],
  );
  const selectable = scored.filter((row) => !saved.has(row.keyword.toLowerCase()));
  const allSelected = selectable.length > 0 && selectable.every((row) => selected.has(row.keyword));

  function toggle(keyword: string): void {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(keyword)) next.delete(keyword);
      else next.add(keyword);
      return next;
    });
  }

  function toggleAll(): void {
    setSelected(allSelected ? new Set() : new Set(selectable.map((row) => row.keyword)));
  }

  function save(): void {
    const items = scored
      .filter((row) => selected.has(row.keyword))
      .map(({ keyword, searchVolume, difficulty, cpc, intent }) => ({ keyword, searchVolume, difficulty, cpc, intent }));
    startTransition(async () => {
      const result = await saveKeywords(siteId, items, source);
      if (result.error !== null) {
        toast.error(result.error);
        return;
      }
      toast.success(`Saved ${result.data.saved} keyword${result.data.saved === 1 ? "" : "s"}`);
      setSelected(new Set());
      router.refresh();
    });
  }

  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">No keywords found. Try a broader topic.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {selected.size > 0 ? `${selected.size} selected` : `${rows.length} keywords, best opportunities first`}
        </p>
        <Button type="button" size="sm" onClick={save} disabled={selected.size === 0 || pending}>
          {pending ? <LoaderCircle aria-hidden className="animate-spin" /> : <Plus aria-hidden />}
          Track selected keywords
        </Button>
      </div>
      <Table>
        <THead>
          <TR>
            <TH className="w-10">
              <input
                type="checkbox"
                aria-label="Select all keywords"
                checked={allSelected}
                onChange={toggleAll}
                disabled={selectable.length === 0}
                className="size-4 accent-[hsl(var(--primary))]"
              />
            </TH>
            <TH>Keyword</TH>
            <TH className="text-right">Score</TH>
            <TH className="text-right">Searches / mo</TH>
            <TH>Difficulty</TH>
            <TH>Intent</TH>
            {showCompetitorRanking ? <TH className="text-right">Their position</TH> : null}
            {showCompetitorRanking ? <TH className="text-right">Their visits / mo</TH> : null}
          </TR>
        </THead>
        <TBody>
          {scored.map((row) => {
            const isSaved = saved.has(row.keyword.toLowerCase());
            const checkboxId = `pick-${row.keyword}`;
            return (
              <TR key={row.keyword}>
                <TD>
                  {isSaved ? null : (
                    <input
                      id={checkboxId}
                      type="checkbox"
                      checked={selected.has(row.keyword)}
                      onChange={() => toggle(row.keyword)}
                      className="size-4 accent-[hsl(var(--primary))]"
                    />
                  )}
                </TD>
                <TD className="max-w-xs">
                  <label htmlFor={isSaved ? undefined : checkboxId} className="flex items-center gap-2">
                    <span className="truncate font-medium">{row.keyword}</span>
                    {isSaved ? <Badge variant="success">Tracked</Badge> : null}
                  </label>
                </TD>
                <TD className="text-right tabular-nums">{row.score}</TD>
                <TD className="text-right tabular-nums">{formatNumber(row.searchVolume)}</TD>
                <TD>
                  <DifficultyBadge difficulty={row.difficulty} />
                </TD>
                <TD>
                  <IntentBadge intent={row.intent} />
                </TD>
                {showCompetitorRanking ? <TD className="text-right tabular-nums">{row.position ?? "—"}</TD> : null}
                {showCompetitorRanking ? <TD className="text-right tabular-nums">{formatNumber(row.estimatedTraffic)}</TD> : null}
              </TR>
            );
          })}
        </TBody>
      </Table>
    </div>
  );
}
