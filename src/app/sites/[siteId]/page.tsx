import { ArrowRight, Circle, CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { JSX } from "react";
import { Callout } from "@/components/shared/Callout";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { getAiReferrals, getSearchSummary, getTopQueries, getTrafficSummary } from "@/lib/analytics";
import { db } from "@/lib/db";
import { integrationState } from "@/lib/integrations/status";
import { settle } from "@/lib/result";
import { summarizeVisibility } from "@/lib/seo/ai-visibility";
import { countBySeverity, readIssues } from "@/lib/seo/html";
import { findOpportunities } from "@/lib/seo/opportunities";
import { getSite } from "@/lib/sites";
import { formatDate, formatDecimal, formatNumber, formatPercent, percentChange } from "@/lib/utils";

export const metadata: Metadata = { title: "Overview" };

const DAYS = 28;

export default async function OverviewPage({ params }: { params: Promise<{ siteId: string }> }): Promise<JSX.Element> {
  const { siteId } = await params;
  const site = await getSite(siteId);
  const integrations = integrationState();
  const gsc = integrations.google ? site.gscProperty : null;
  const ga4 = integrations.google ? site.ga4PropertyId : null;

  const [search, queries, traffic, aiReferrals, counts, lastAudit, lastAiRun] = await Promise.all([
    gsc ? settle(getSearchSummary(gsc, DAYS), "overview:gsc") : null,
    gsc ? settle(getTopQueries(gsc, DAYS), "overview:queries") : null,
    ga4 ? settle(getTrafficSummary(ga4, DAYS), "overview:ga4") : null,
    ga4 ? settle(getAiReferrals(ga4, DAYS), "overview:ai-referrals") : null,
    db.site.findUniqueOrThrow({
      where: { id: siteId },
      select: { _count: { select: { keywords: true, competitors: true, aiPrompts: true } } },
    }),
    db.job.findFirst({
      where: { siteId, type: "AUDIT", status: "SUCCEEDED" },
      orderBy: { createdAt: "desc" },
      include: { auditPages: { select: { issues: true } } },
    }),
    db.job.findFirst({
      where: { siteId, type: "AI_VISIBILITY", status: "SUCCEEDED" },
      orderBy: { createdAt: "desc" },
      include: { aiChecks: { select: { brandMentioned: true, siteCited: true } } },
    }),
  ]);

  const errors = [search, queries, traffic, aiReferrals].filter((r) => r !== null && !r.ok).map((r) => (r && !r.ok ? r.error : ""));
  const searchData = search?.ok ? search.value : null;
  const trafficData = traffic?.ok ? traffic.value : null;
  const aiVisits = aiReferrals?.ok ? aiReferrals.value.reduce((sum, r) => sum + r.sessions, 0) : null;
  const opportunities = queries?.ok ? findOpportunities(queries.value, 5) : [];
  const visibility = lastAiRun ? summarizeVisibility(lastAiRun.aiChecks) : null;
  const auditCounts = lastAudit ? countBySeverity(lastAudit.auditPages.flatMap((p) => readIssues(p.issues))) : null;

  const base = `/sites/${siteId}`;
  const checklist = [
    { done: Boolean(gsc), label: "Connect Google Search Console", href: gsc ? `${base}/settings` : "/setup" },
    { done: Boolean(ga4), label: "Connect Google Analytics 4", href: ga4 ? `${base}/settings` : "/setup" },
    { done: counts._count.keywords > 0, label: "Save keywords to track", href: `${base}/keywords` },
    { done: counts._count.competitors > 0, label: "Add your competitors", href: `${base}/competitors` },
    { done: lastAudit !== null, label: "Run a site audit", href: `${base}/audit` },
    { done: counts._count.aiPrompts > 0, label: "Add questions for AI visibility", href: `${base}/ai-visibility` },
  ];
  const remaining = checklist.filter((item) => !item.done).length;

  return (
    <>
      <PageHeader title="Overview" description={`${site.domain}, last ${DAYS} days.`} />

      {errors.length > 0 ? (
        <div className="mb-6 space-y-3">
          {errors.map((message) => (
            <Callout key={message} tone="danger" title="Couldn't load some data">
              {message}
            </Callout>
          ))}
        </div>
      ) : null}

      {remaining > 0 ? (
        <Card className="mb-6">
          <CardHeader title="Getting started" description={`${checklist.length - remaining} of ${checklist.length} done. Each step unlocks more of the dashboard.`} />
          <CardContent>
            <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {checklist.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="flex min-h-11 items-center gap-3 rounded-md px-3 text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {item.done ? (
                      <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
                    ) : (
                      <Circle aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                    )}
                    <span className={item.done ? "text-muted-foreground line-through" : undefined}>{item.label}</span>
                    <span className="sr-only">{item.done ? "(done)" : "(to do)"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Clicks from Google"
          value={formatNumber(searchData?.current.clicks)}
          change={searchData ? percentChange(searchData.current.clicks, searchData.previous.clicks) : null}
          hint={gsc ? undefined : "Connect Search Console"}
        />
        <StatCard
          label="Times shown in Google"
          value={formatNumber(searchData?.current.impressions, { compact: true })}
          change={searchData ? percentChange(searchData.current.impressions, searchData.previous.impressions) : null}
          hint={gsc ? undefined : "Connect Search Console"}
        />
        <StatCard
          label="Average Google position"
          value={searchData && searchData.current.impressions > 0 ? formatDecimal(searchData.current.position) : "—"}
          change={searchData && searchData.previous.position > 0 ? percentChange(searchData.current.position, searchData.previous.position) : null}
          lowerIsBetter
          hint={gsc ? "Lower is better" : "Connect Search Console"}
        />
        <StatCard
          label="Website visits"
          value={formatNumber(trafficData?.current.sessions)}
          change={trafficData ? percentChange(trafficData.current.sessions, trafficData.previous.sessions) : null}
          hint={ga4 ? undefined : "Connect Google Analytics"}
        />
        <StatCard
          label="Visits from AI assistants"
          value={formatNumber(aiVisits)}
          hint={ga4 ? "ChatGPT, Perplexity, Gemini, Copilot…" : "Connect Google Analytics"}
        />
        <StatCard
          label="AI answers mentioning you"
          value={formatPercent(visibility?.mentionRate, 0)}
          hint={visibility ? `Across ${visibility.total} AI answers` : "Run an AI visibility check"}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Quick wins from Google"
            description="Searches where a better page or title could bring many more clicks."
            actions={
              gsc ? (
                <Link href={`${base}/performance`} className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap text-sm text-link hover:underline md:min-h-0">
                  See all <ArrowRight aria-hidden className="size-4" />
                </Link>
              ) : undefined
            }
          />
          <CardContent>
            {opportunities.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {gsc ? "No clear quick wins in the last 28 days." : "Connect Search Console to see these."}
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {opportunities.map((o) => (
                  <li key={o.query} className="flex items-center justify-between gap-4 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{o.query}</p>
                      <p className="text-xs text-muted-foreground">
                        Position {formatDecimal(o.position)} · {formatNumber(o.impressions)} views
                      </p>
                    </div>
                    <Badge variant="success">+{formatNumber(o.potentialClicks)} clicks</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title="Site health"
            description={lastAudit ? `Last audit ${formatDate(lastAudit.createdAt)}, ${lastAudit.auditPages.length} pages.` : "Run an audit to find technical problems."}
            actions={
              <Link href={`${base}/audit`} className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap text-sm text-link hover:underline md:min-h-0">
                Open audit <ArrowRight aria-hidden className="size-4" />
              </Link>
            }
          />
          <CardContent>
            {auditCounts ? (
              <dl className="grid grid-cols-3 gap-4 text-center">
                <div className="rounded-md border border-border p-4">
                  <dt className="text-xs text-muted-foreground">Errors</dt>
                  <dd className="mt-1 font-display text-2xl font-semibold text-danger">{auditCounts.error}</dd>
                </div>
                <div className="rounded-md border border-border p-4">
                  <dt className="text-xs text-muted-foreground">Warnings</dt>
                  <dd className="mt-1 font-display text-2xl font-semibold text-warning">{auditCounts.warning}</dd>
                </div>
                <div className="rounded-md border border-border p-4">
                  <dt className="text-xs text-muted-foreground">Tips</dt>
                  <dd className="mt-1 font-display text-2xl font-semibold">{auditCounts.info}</dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">No audit yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
