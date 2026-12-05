import { KeyRound, Network, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { JSX } from "react";
import { addKeyword, checkRankings, deleteKeyword, groupKeywordsIntoTopics } from "@/actions/keywords";
import { InlineAddForm } from "@/components/features/forms/InlineAddForm";
import { KeywordPickerTable } from "@/components/features/keywords/KeywordPickerTable";
import { KeywordResearchForm } from "@/components/features/keywords/KeywordResearchForm";
import { ActionButton, ConfirmActionButton } from "@/components/shared/ActionButton";
import { Callout, IntegrationNotice } from "@/components/shared/Callout";
import { EmptyState } from "@/components/shared/EmptyState";
import { JobProgress } from "@/components/shared/JobProgress";
import { IntentBadge } from "@/components/shared/KeywordBadges";
import { PageHeader } from "@/components/shared/PageHeader";
import { PositionCell } from "@/components/shared/PositionCell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { db } from "@/lib/db";
import { integrationState } from "@/lib/integrations/status";
import { latestJobView } from "@/lib/jobs";
import { marketLabel } from "@/lib/markets";
import { KeywordIdeasResultSchema } from "@/lib/research";
import { scoreKeywordOpportunity } from "@/lib/seo/scoring";
import { getSite } from "@/lib/sites";
import { cn, formatDate, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Keywords" };

function trackedSummary(count: number, lastChecked: Date | null): string {
  if (count === 0) return "Keywords you save get your real Google position, clicks, and impressions from Search Console.";
  const noun = count === 1 ? "keyword" : "keywords";
  const checked = lastChecked ? `last checked ${formatDate(lastChecked)}` : "not checked yet";
  return `${count} ${noun}, ${checked}. Positions, clicks, and impressions cover the last 7 days of Search Console data.`;
}

/** Explains what rankings need when Search Console isn't linked yet. */
function RankingsNotice({ googleConnected, settingsHref }: Readonly<{ googleConnected: boolean; settingsHref: string }>): JSX.Element {
  return (
    <Callout
      tone="info"
      title="Rankings need Search Console"
      action={
        <Button asChild variant="outline" size="sm">
          <Link href={googleConnected ? settingsHref : "/setup"}>{googleConnected ? "Open settings" : "Open setup guide"}</Link>
        </Button>
      }
    >
      {googleConnected
        ? "Pick this site's Search Console property in Settings to see where you rank for each keyword."
        : "Connect Google (free) to see your real position, clicks, and impressions for each keyword."}
    </Callout>
  );
}

export default async function KeywordsPage({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ siteId: string }>;
  searchParams: Promise<{ research?: string }>;
}>): Promise<JSX.Element> {
  const [{ siteId }, query] = await Promise.all([params, searchParams]);
  const site = await getSite(siteId);
  const integrations = integrationState();
  const canCheckRanks = integrations.google && Boolean(site.gscProperty);

  const [keywords, recentResearch, selectedResearch, rankJob] = await Promise.all([
    db.keyword.findMany({
      where: { siteId },
      include: { rankings: { orderBy: { checkedAt: "desc" }, take: 2 } },
      orderBy: [{ cluster: { sort: "asc", nulls: "last" } }, { searchVolume: { sort: "desc", nulls: "last" } }, { keyword: "asc" }],
    }),
    db.researchQuery.findMany({
      where: { siteId, kind: "keyword_ideas" },
      select: { id: true, input: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    query.research
      ? db.researchQuery.findFirst({ where: { id: query.research, siteId, kind: "keyword_ideas" } })
      : Promise.resolve(null),
    latestJobView(siteId, "RANK_CHECK"),
  ]);

  const parsedResearch = selectedResearch ? KeywordIdeasResultSchema.safeParse(selectedResearch.results) : null;
  const savedKeywords = keywords.map((k) => k.keyword);
  const lastChecked = keywords.flatMap((k) => k.rankings.slice(0, 1)).reduce<Date | null>(
    (latest, r) => (latest === null || r.checkedAt > latest ? r.checkedAt : latest),
    null,
  );
  const base = `/sites/${siteId}`;
  const showBingNotice = !integrations.bing;
  const showRankNotice = !canCheckRanks && keywords.length > 0;

  const rows = keywords.map((k) => {
    const [latest, previous] = k.rankings;
    return {
      ...k,
      latest: latest ?? null,
      previousPosition: previous?.position ?? null,
      score: scoreKeywordOpportunity({
        searchVolume: k.searchVolume,
        intent: k.intent,
        currentPosition: latest?.position ?? null,
      }),
    };
  });
  // Without Bing counts or Search Console positions every score is 0: hide those columns instead of showing noise.
  const hasVolumes = rows.some((k) => k.searchVolume !== null);
  const hasScores = hasVolumes || rows.some((k) => k.latest?.position != null);

  return (
    <>
      <PageHeader
        title="Keywords"
        description={`Find what people search for in ${marketLabel(site.country)}, then track your real Google position from Search Console.`}
        actions={
          keywords.length > 0 ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <ActionButton
                variant="outline"
                action={groupKeywordsIntoTopics.bind(null, siteId)}
                successMessage="Keywords grouped into topics"
                pendingLabel="Grouping…"
                disabled={!integrations.openai || keywords.length < 3}
              >
                <Network aria-hidden /> Group into topics
              </ActionButton>
              <ActionButton
                action={checkRankings.bind(null, siteId)}
                successMessage="Ranking check started"
                pendingLabel="Starting…"
                disabled={!canCheckRanks || rankJob?.status === "RUNNING"}
              >
                <RefreshCw aria-hidden /> Check rankings
              </ActionButton>
            </div>
          ) : undefined
        }
      />

      {showBingNotice || showRankNotice ? (
        <div className="mb-6 space-y-4">
          {showBingNotice ? (
            <IntegrationNotice service="Bing Webmaster Tools">
              Keyword ideas work without it. Add a free Bing API key to see how many people search for each one.
            </IntegrationNotice>
          ) : null}
          {showRankNotice ? <RankingsNotice googleConnected={integrations.google} settingsHref={`${base}/settings`} /> : null}
        </div>
      ) : null}

      <JobProgress job={rankJob} label="Ranking check" />

      <Card className="mb-6">
        <CardHeader
          title="Find keywords"
          description="Enter a product, service, or topic. You'll get the searches people really type, with Bing search counts and where you already rank."
        />
        <CardContent className="space-y-6">
          <KeywordResearchForm siteId={siteId} />

          {recentResearch.length > 0 ? (
            <div>
              <h3 className="text-xs font-medium text-muted-foreground">Recent searches</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {recentResearch.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`${base}/keywords?research=${r.id}`}
                      aria-current={r.id === query.research ? "true" : undefined}
                      className={cn(
                        "inline-flex min-h-11 items-center rounded-full border border-border px-3 text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-8",
                        r.id === query.research && "border-primary bg-primary/10",
                      )}
                    >
                      {r.input}
                      <span className="sr-only">, searched {formatDate(r.createdAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {query.research && !selectedResearch ? (
            <Callout tone="warning">That search result wasn&apos;t found. It may have been deleted.</Callout>
          ) : null}
          {parsedResearch && !parsedResearch.success ? (
            <Callout tone="danger" title="Couldn't read this saved result">
              The stored data is in an unexpected format. Run the search again.
            </Callout>
          ) : null}
          {selectedResearch && parsedResearch?.success ? (
            <div>
              <h3 className="mb-3 text-base font-medium">
                Ideas for &ldquo;{selectedResearch.input}&rdquo;
              </h3>
              <KeywordPickerTable siteId={siteId} rows={parsedResearch.data} source="RESEARCH" savedKeywords={savedKeywords} />
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title="Tracked keywords"
          description={trackedSummary(keywords.length, lastChecked)}
        />
        <CardContent className="space-y-6">
          <div className="max-w-xl">
            <InlineAddForm
              id="add-keyword"
              label="Add a keyword yourself"
              placeholder="e.g. chocolate wedding cake"
              buttonLabel="Add keyword"
              successMessage="Keyword added"
              action={addKeyword.bind(null, siteId)}
            />
          </div>

          {rows.length === 0 ? (
            <EmptyState
              icon={KeyRound}
              title="No keywords tracked yet"
              description="Search for a topic above and tick the keywords you want, or add one yourself."
            />
          ) : (
            <>
              <Table>
                <THead>
                  <TR>
                    <TH>Keyword</TH>
                    <TH>Topic</TH>
                    {hasScores ? <TH className="text-right">Score</TH> : null}
                    {hasVolumes ? <TH className="text-right">Bing searches / mo</TH> : null}
                    <TH>Intent</TH>
                    <TH className="text-right">Your position</TH>
                    <TH className="text-right">Clicks</TH>
                    <TH className="text-right">Shown</TH>
                    <TH>
                      <span className="sr-only">Actions</span>
                    </TH>
                  </TR>
                </THead>
                <TBody>
                  {rows.map((k) => (
                    <TR key={k.id}>
                      <TD className="max-w-xs">
                        <span className="block truncate font-medium">{k.keyword}</span>
                        {k.latest?.url ? (
                          <span className="block truncate text-xs text-muted-foreground" title={k.latest.url}>
                            {k.latest.url.replace(/^https?:\/\/(www\.)?/, "")}
                          </span>
                        ) : null}
                      </TD>
                      <TD className="max-w-[10rem] truncate text-muted-foreground">{k.cluster ?? "—"}</TD>
                      {hasScores ? <TD className="text-right tabular-nums">{k.score}</TD> : null}
                      {hasVolumes ? <TD className="text-right tabular-nums">{formatNumber(k.searchVolume)}</TD> : null}
                      <TD>
                        <IntentBadge intent={k.intent} />
                      </TD>
                      <TD className="text-right">
                        {k.latest ? (
                          <PositionCell current={k.latest.position} previous={k.previousPosition} />
                        ) : (
                          <span className="text-muted-foreground">Not checked</span>
                        )}
                      </TD>
                      <TD className="text-right tabular-nums">{k.latest ? formatNumber(k.latest.clicks) : "—"}</TD>
                      <TD className="text-right tabular-nums">{k.latest ? formatNumber(k.latest.impressions) : "—"}</TD>
                      <TD>
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            href={`${base}/content?keyword=${encodeURIComponent(k.keyword)}`}
                            className="inline-flex size-11 items-center justify-center rounded-md hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:size-8"
                            aria-label={`Write a page for ${k.keyword}`}
                            title="Write a page for this keyword"
                          >
                            <Sparkles aria-hidden className="size-4" />
                          </Link>
                          <ConfirmActionButton
                            variant="ghost"
                            size="icon"
                            aria-label={`Stop tracking ${k.keyword}`}
                            title={`Stop tracking "${k.keyword}"?`}
                            description="Its ranking history will be deleted too."
                            confirmLabel="Stop tracking"
                            successMessage="Keyword removed"
                            action={deleteKeyword.bind(null, siteId, k.id)}
                          >
                            <Trash2 aria-hidden />
                          </ConfirmActionButton>
                        </div>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
              <p className="text-xs text-muted-foreground">
                {hasScores ? (
                  <>
                    <strong className="font-medium">Score</strong> (0-100) ranks keywords by how worth working on they are; start with
                    the highest.{" "}
                  </>
                ) : null}
                <strong className="font-medium">Shown</strong> is how often Google showed your site for it in the last 7 days.
              </p>
            </>
          )}
        </CardContent>
      </Card>
    </>
  );
}
