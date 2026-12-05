import { ChartLine, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { JSX } from "react";
import { TrackKeywordButton } from "@/components/features/keywords/TrackKeywordButton";
import { SearchInsights } from "@/components/features/performance/SearchInsights";
import { Callout } from "@/components/shared/Callout";
import { EmptyState } from "@/components/shared/EmptyState";
import { ExternalLink } from "@/components/shared/ExternalLink";
import { PageHeader } from "@/components/shared/PageHeader";
import { SegmentedLinks } from "@/components/shared/SegmentedLinks";
import { StatCard } from "@/components/shared/StatCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import {
  getAiReferrals,
  getPagesOverTime,
  getQueryPageRows,
  getSearchSummary,
  getTopLandingPages,
  getTopPages,
  getTopQueries,
  getTrafficByChannel,
  getTrafficSummary,
  parseRange,
  RANGE_OPTIONS,
} from "@/lib/analytics";
import { db } from "@/lib/db";
import { integrationState } from "@/lib/integrations/status";
import { settle, type Settled } from "@/lib/result";
import { findCannibalization, findDecliningPages } from "@/lib/seo/insights";
import { findOpportunities } from "@/lib/seo/opportunities";
import { getSite } from "@/lib/sites";
import { formatDecimal, formatNumber, formatPercent, percentChange, truncate } from "@/lib/utils";

export const metadata: Metadata = { title: "Performance" };

function errorsOf(results: (Settled<unknown> | null)[]): string[] {
  return results.flatMap((r) => (r && !r.ok ? [r.error] : []));
}

/** Show a path instead of the full URL: the domain is the same on every row. */
function pathOf(url: string): string {
  try {
    const { pathname, search } = new URL(url);
    return `${pathname}${search}`;
  } catch {
    return url;
  }
}

export default async function PerformancePage({
  params,
  searchParams,
}: {
  params: Promise<{ siteId: string }>;
  searchParams: Promise<{ days?: string }>;
}): Promise<JSX.Element> {
  const [{ siteId }, query] = await Promise.all([params, searchParams]);
  const days = parseRange(query.days);
  const site = await getSite(siteId);
  const integrations = integrationState();
  const gsc = integrations.google ? site.gscProperty : null;
  const ga4 = integrations.google ? site.ga4PropertyId : null;

  const [summary, queries, pages, pagesOverTime, queryPages, traffic, channels, landing, aiReferrals, tracked] = await Promise.all([
    gsc ? settle(getSearchSummary(gsc, days), "performance:summary") : null,
    gsc ? settle(getTopQueries(gsc, days), "performance:queries") : null,
    gsc ? settle(getTopPages(gsc, days), "performance:pages") : null,
    gsc ? settle(getPagesOverTime(gsc, days), "performance:declining") : null,
    gsc ? settle(getQueryPageRows(gsc, days), "performance:competing") : null,
    ga4 ? settle(getTrafficSummary(ga4, days), "performance:traffic") : null,
    ga4 ? settle(getTrafficByChannel(ga4, days), "performance:channels") : null,
    ga4 ? settle(getTopLandingPages(ga4, days), "performance:landing") : null,
    ga4 ? settle(getAiReferrals(ga4, days), "performance:ai") : null,
    db.keyword.findMany({ where: { siteId }, select: { keyword: true } }),
  ]);

  const trackedSet = new Set(tracked.map((k) => k.keyword));
  const searchErrors = errorsOf([summary, queries, pages, pagesOverTime, queryPages]);
  const declining = pagesOverTime?.ok ? findDecliningPages(pagesOverTime.value.current, pagesOverTime.value.previous) : null;
  const competing = queryPages?.ok ? findCannibalization(queryPages.value) : null;
  const trafficErrors = errorsOf([traffic, channels, landing, aiReferrals]);
  const s = summary?.ok ? summary.value : null;
  const t = traffic?.ok ? traffic.value : null;
  const queryRows = queries?.ok ? queries.value : [];
  const opportunities = findOpportunities(queryRows, 25);
  const channelRows = channels?.ok ? channels.value : [];
  const channelTotal = channelRows.reduce((sum, c) => sum + c.sessions, 0);
  const aiRows = aiReferrals?.ok ? aiReferrals.value : [];
  const base = `/sites/${siteId}`;

  return (
    <>
      <PageHeader
        title="Performance"
        description="How people find your site on Google and what they do once they arrive."
        actions={
          // A date range only means something once there is data to filter.
          integrations.google ? (
            <SegmentedLinks
              label="Date range"
              options={RANGE_OPTIONS.map((d) => ({ href: `${base}/performance?days=${d}`, label: `${d} days`, active: d === days }))}
            />
          ) : undefined
        }
      />

      {integrations.google ? null : (
        <Card>
          <EmptyState
            level={2}
            icon={ChartLine}
            title="Connect Google to see your traffic"
            description="Add a free Google service account to see your searches, clicks, and rankings from Search Console, and your visits from Google Analytics."
            action={
              <Button asChild>
                <Link href="/setup">Open setup guide</Link>
              </Button>
            }
          />
        </Card>
      )}

      {/* ─── Google Search ─────────────────────────────────────────── */}
      {integrations.google && !site.gscProperty ? (
        <Callout
          tone="info"
          title="Search Console isn't linked to this site"
          className="mb-6"
          action={
            <Button asChild variant="outline" size="sm">
              <Link href={`${base}/settings`}>Open settings</Link>
            </Button>
          }
        >
          Pick your Search Console property in Settings to see searches, clicks, and rankings.
        </Callout>
      ) : null}

      {searchErrors.map((message) => (
        <Callout key={message} tone="danger" title="Couldn't load Search Console data" className="mb-6">
          {message}
        </Callout>
      ))}

      {gsc ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Clicks" value={formatNumber(s?.current.clicks)} change={s ? percentChange(s.current.clicks, s.previous.clicks) : null} />
            <StatCard
              label="Times shown"
              value={formatNumber(s?.current.impressions, { compact: true })}
              change={s ? percentChange(s.current.impressions, s.previous.impressions) : null}
            />
            <StatCard label="Click rate" value={formatPercent(s?.current.ctr)} change={s ? percentChange(s.current.ctr, s.previous.ctr) : null} hint="Clicks ÷ times shown" />
            <StatCard
              label="Average position"
              value={s && s.current.impressions > 0 ? formatDecimal(s.current.position) : "—"}
              change={s && s.previous.position > 0 ? percentChange(s.current.position, s.previous.position) : null}
              lowerIsBetter
              hint="Lower is better"
            />
          </div>

          <Card>
            <CardHeader
              title="Opportunities"
              description={
                <>
                  <strong className="font-medium text-foreground">Push up</strong>: you rank 4-20; a stronger page could reach the top 3.{" "}
                  <strong className="font-medium text-foreground">Fix title</strong>: you rank well but few people click; rewrite the title and description.
                </>
              }
            />
            <CardContent>
              {opportunities.length === 0 ? (
                <p className="text-sm text-muted-foreground">No clear opportunities in this period. Try a longer date range.</p>
              ) : (
                <Table>
                  <THead>
                    <TR>
                      <TH>Search</TH>
                      <TH>What to do</TH>
                      <TH className="text-right">Position</TH>
                      <TH className="text-right">Times shown</TH>
                      <TH className="text-right">Click rate</TH>
                      <TH className="text-right">Possible extra clicks</TH>
                      <TH>
                        <span className="sr-only">Actions</span>
                      </TH>
                    </TR>
                  </THead>
                  <TBody>
                    {opportunities.map((o) => (
                      <TR key={o.query}>
                        <TD className="max-w-xs truncate font-medium">{o.query}</TD>
                        <TD>
                          {o.kind === "quick-win" ? <Badge variant="info">Push up</Badge> : <Badge variant="warning">Fix title</Badge>}
                        </TD>
                        <TD className="text-right tabular-nums">{formatDecimal(o.position)}</TD>
                        <TD className="text-right tabular-nums">{formatNumber(o.impressions)}</TD>
                        <TD className="text-right tabular-nums">{formatPercent(o.ctr)}</TD>
                        <TD className="text-right tabular-nums text-success">+{formatNumber(o.potentialClicks)}</TD>
                        <TD>
                          <div className="flex items-center justify-end gap-1">
                            <TrackKeywordButton siteId={siteId} keyword={o.query.toLowerCase()} tracked={trackedSet.has(o.query.toLowerCase())} />
                            <Link
                              href={`${base}/content?keyword=${encodeURIComponent(o.query)}`}
                              className="inline-flex h-11 items-center gap-1 rounded-md px-3 text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-8"
                              aria-label={`Write an improved page for ${o.query}`}
                            >
                              <Sparkles aria-hidden className="size-4" /> Improve
                            </Link>
                          </div>
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader title="Top searches" description="What people typed into Google before seeing your site." />
              <CardContent>
                {queryRows.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No search data for this period yet.</p>
                ) : (
                  <Table>
                    <THead>
                      <TR>
                        <TH>Search</TH>
                        <TH className="text-right">Clicks</TH>
                        <TH className="text-right">Shown</TH>
                        <TH className="text-right">Position</TH>
                      </TR>
                    </THead>
                    <TBody>
                      {queryRows.slice(0, 25).map((row) => (
                        <TR key={row.query}>
                          <TD className="max-w-[16rem] truncate">{row.query}</TD>
                          <TD className="text-right tabular-nums">{formatNumber(row.clicks)}</TD>
                          <TD className="text-right tabular-nums">{formatNumber(row.impressions)}</TD>
                          <TD className="text-right tabular-nums">{formatDecimal(row.position)}</TD>
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader title="Top pages on Google" description="Your pages that got the most clicks from search." />
              <CardContent>
                {!pages?.ok || pages.value.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No page data for this period yet.</p>
                ) : (
                  <Table>
                    <THead>
                      <TR>
                        <TH>Page</TH>
                        <TH className="text-right">Clicks</TH>
                        <TH className="text-right">Shown</TH>
                        <TH className="text-right">Position</TH>
                      </TR>
                    </THead>
                    <TBody>
                      {pages.value.map((row) => (
                        <TR key={row.page}>
                          <TD className="max-w-[16rem]">
                            <ExternalLink href={row.page} className="max-w-full">
                              <span className="truncate">{truncate(pathOf(row.page), 60)}</span>
                            </ExternalLink>
                          </TD>
                          <TD className="text-right tabular-nums">{formatNumber(row.clicks)}</TD>
                          <TD className="text-right tabular-nums">{formatNumber(row.impressions)}</TD>
                          <TD className="text-right tabular-nums">{formatDecimal(row.position)}</TD>
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>

          <SearchInsights days={days} declining={declining} competing={competing} />
        </div>
      ) : null}

      {/* ─── Google Analytics ──────────────────────────────────────── */}
      <div className="mt-8 space-y-6">
        {integrations.google && !site.ga4PropertyId ? (
          <Callout
            tone="info"
            title="Google Analytics isn't linked to this site"
            action={
              <Button asChild variant="outline" size="sm">
                <Link href={`${base}/settings`}>Open settings</Link>
              </Button>
            }
          >
            Add your GA4 property ID in Settings to see visits, engagement, and traffic from AI assistants.
          </Callout>
        ) : null}

        {trafficErrors.map((message) => (
          <Callout key={message} tone="danger" title="Couldn't load Google Analytics data">
            {message}
          </Callout>
        ))}

        {ga4 ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Visits" value={formatNumber(t?.current.sessions)} change={t ? percentChange(t.current.sessions, t.previous.sessions) : null} />
              <StatCard
                label="Engaged visits"
                value={formatNumber(t?.current.engagedSessions)}
                change={t ? percentChange(t.current.engagedSessions, t.previous.engagedSessions) : null}
                hint="Stayed 10s+, viewed 2+ pages, or converted"
              />
              <StatCard
                label="Key events"
                value={formatNumber(t?.current.keyEvents)}
                change={t ? percentChange(t.current.keyEvents, t.previous.keyEvents) : null}
                hint="Sign-ups, purchases, or whatever you marked as key"
              />
              <StatCard
                label="Visits from AI assistants"
                value={formatNumber(aiRows.reduce((sum, r) => sum + r.sessions, 0))}
                hint="ChatGPT, Perplexity, Gemini, Copilot, Claude"
              />
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <Card>
                <CardHeader title="Where visits come from" />
                <CardContent>
                  {channelRows.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No visits recorded in this period.</p>
                  ) : (
                    <ul className="space-y-3">
                      {channelRows.map((c) => {
                        const share = channelTotal > 0 ? c.sessions / channelTotal : 0;
                        return (
                          <li key={c.channel} className="text-sm">
                            <div className="flex items-center justify-between gap-4">
                              <span className="truncate">{c.channel}</span>
                              <span className="tabular-nums text-muted-foreground">
                                {formatNumber(c.sessions)} · {formatPercent(share, 0)}
                              </span>
                            </div>
                            <div className="mt-1.5 h-1.5 rounded-full bg-muted" aria-hidden>
                              <div className="h-1.5 rounded-full bg-primary" style={{ width: `${Math.max(share * 100, 1)}%` }} />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader title="AI assistants sending visits" description="The clearest sign your AEO/GEO work is paying off." />
                <CardContent>
                  {aiRows.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No visits from AI assistants in this period yet.</p>
                  ) : (
                    <ul className="divide-y divide-border">
                      {aiRows.map((r) => (
                        <li key={r.source} className="flex items-center justify-between gap-4 py-2 text-sm">
                          <span className="truncate">{r.source}</span>
                          <span className="tabular-nums">{formatNumber(r.sessions)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>

              <Card className="xl:col-span-1">
                <CardHeader title="Top landing pages" description="First page people saw on your site." />
                <CardContent>
                  {!landing?.ok || landing.value.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No landing page data for this period.</p>
                  ) : (
                    <ul className="divide-y divide-border">
                      {landing.value.slice(0, 10).map((row) => (
                        <li key={row.page} className="flex items-center justify-between gap-4 py-2 text-sm">
                          <span className="min-w-0 truncate" title={row.page}>
                            {row.page}
                          </span>
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            {formatNumber(row.sessions)} · {formatPercent(row.engagementRate, 0)} engaged
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        ) : null}
      </div>
    </>
  );
}
