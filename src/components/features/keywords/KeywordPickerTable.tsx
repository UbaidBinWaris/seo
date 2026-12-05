"use client";

import { LoaderCircle, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type JSX } from "react";
import { toast } from "sonner";
import { saveKeywords } from "@/actions/keywords";
import { ExternalLink } from "@/components/shared/ExternalLink";
import { IntentBadge, TrendBadge } from "@/components/shared/KeywordBadges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { scoreKeywordOpportunity } from "@/lib/seo/scoring";
import { formatDecimal, formatNumber } from "@/lib/utils";

export type PickerRow = {
  keyword: string;
  /** Monthly Bing searches */
  searchVolume: number | null;
  intent: string | null;
  trend?: number | null;
  /** Google suggests it for the bare topic */
  popular?: boolean;
  /** Your Google position (Search Console) */
  yourPosition?: number | null;
  /** The competitor page that targets it */
  url?: string | null;
};

/** Research can return hundreds of keywords: the best ones come first, the long tail waits behind "Show all". */
const VISIBLE_LIMIT = 50;

const checkboxClass =
  "size-4 cursor-pointer accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";
/** A 44px tap area on phones around a 16px checkbox; the negative margin keeps row height unchanged. */
const checkboxHitArea = "-m-3 inline-flex size-11 cursor-pointer items-center justify-center md:m-0 md:size-auto";

function pathOf(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

/** Research results with checkboxes: pick keywords and save them for tracking. */
export function KeywordPickerTable({
  siteId,
  rows,
  source,
  savedKeywords,
  showCompetitorPage = false,
}: Readonly<{
  siteId: string;
  rows: PickerRow[];
  source: "RESEARCH" | "COMPETITOR";
  savedKeywords: string[];
  showCompetitorPage?: boolean;
}>): JSX.Element {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showAll, setShowAll] = useState(false);
  const saved = useMemo(() => new Set(savedKeywords), [savedKeywords]);

  const scored = useMemo(
    () =>
      rows
        .map((row) => ({ ...row, score: scoreKeywordOpportunity({ ...row, currentPosition: row.yourPosition ?? null }) }))
        .sort((a, b) => b.score - a.score || Number(b.popular ?? false) - Number(a.popular ?? false)),
    [rows],
  );
  // Columns with nothing in them (no Bing key, no Search Console) are hidden rather than shown as a wall of dashes and zeros.
  const hasVolumes = rows.some((row) => row.searchVolume !== null);
  const hasPositions = rows.some((row) => row.yourPosition != null);
  const hasScores = hasVolumes || hasPositions;
  const visible = showAll ? scored : scored.slice(0, VISIBLE_LIMIT);
  const hiddenCount = scored.length - visible.length;
  // "Select all" means all rows you can see: never silently pick keywords hidden behind "Show all".
  const selectable = visible.filter((row) => !saved.has(row.keyword.toLowerCase()));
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
      .map(({ keyword, searchVolume, intent }) => ({ keyword, searchVolume, intent }));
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
      {/* Stays in reach while ticking rows further down. 109px = the phone header (56) + section tabs (52) + border. */}
      <div className="sticky top-[109px] z-10 -mx-6 flex flex-col gap-2 bg-card/90 px-6 py-2 backdrop-blur sm:flex-row sm:items-center sm:justify-between md:top-0">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {selected.size > 0
            ? `${selected.size} selected`
            : `${rows.length} keywords, ${hasScores ? "best opportunities first" : "most suggested first"}`}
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
              <label className={checkboxHitArea}>
                <input
                  type="checkbox"
                  aria-label={hiddenCount > 0 ? "Select all shown keywords" : "Select all keywords"}
                  checked={allSelected}
                  onChange={toggleAll}
                  disabled={selectable.length === 0}
                  className={checkboxClass}
                />
              </label>
            </TH>
            <TH>Keyword</TH>
            {hasScores ? <TH className="text-right">Score</TH> : null}
            {hasVolumes ? <TH className="text-right">Bing searches / mo</TH> : null}
            <TH>Intent</TH>
            {showCompetitorPage ? <TH>Their page</TH> : null}
            {!showCompetitorPage && hasPositions ? <TH className="text-right">Your position</TH> : null}
          </TR>
        </THead>
        <TBody>
          {visible.map((row) => {
            const isSaved = saved.has(row.keyword.toLowerCase());
            const checkboxId = `pick-${row.keyword}`;
            return (
              <TR key={row.keyword}>
                <TD>
                  {isSaved ? null : (
                    <label className={checkboxHitArea}>
                      <input
                        id={checkboxId}
                        type="checkbox"
                        checked={selected.has(row.keyword)}
                        onChange={() => toggle(row.keyword)}
                        className={checkboxClass}
                      />
                    </label>
                  )}
                </TD>
                <TD className="max-w-xs">
                  <label htmlFor={isSaved ? undefined : checkboxId} className="flex items-center gap-2">
                    <span className="truncate font-medium">{row.keyword}</span>
                    {row.popular ? <Badge variant="info">Popular</Badge> : null}
                    {isSaved ? <Badge variant="success">Tracked</Badge> : null}
                  </label>
                </TD>
                {hasScores ? <TD className="text-right tabular-nums">{row.score}</TD> : null}
                {hasVolumes ? (
                  <TD className="text-right">
                    <span className="inline-flex items-center justify-end gap-2 tabular-nums">
                      {formatNumber(row.searchVolume)}
                      <TrendBadge trend={row.trend ?? null} />
                    </span>
                  </TD>
                ) : null}
                <TD>
                  <IntentBadge intent={row.intent} />
                </TD>
                {showCompetitorPage ? (
                  <TD className="max-w-[14rem]">
                    {row.url ? (
                      <ExternalLink href={row.url} className="max-w-full">
                        <span className="truncate">{pathOf(row.url)}</span>
                      </ExternalLink>
                    ) : (
                      "—"
                    )}
                  </TD>
                ) : null}
                {!showCompetitorPage && hasPositions ? (
                  <TD className="text-right tabular-nums">{formatDecimal(row.yourPosition)}</TD>
                ) : null}
              </TR>
            );
          })}
        </TBody>
      </Table>
      {hiddenCount > 0 ? (
        <Button type="button" variant="ghost" size="sm" onClick={() => setShowAll(true)}>
          Show all {formatNumber(scored.length)} keywords
        </Button>
      ) : null}
      <p className="text-xs text-muted-foreground">
        <strong className="font-medium">Popular</strong> means Google suggests it as soon as someone types the topic: one of its
        most-searched forms. Bing counts are real but small (Bing sees roughly a tenth of Google&apos;s searches), so use them to
        compare keywords, not as Google volume.
      </p>
    </div>
  );
}
