import type { Competitor, ResearchQuery } from "@prisma/client";
import { Plus, RefreshCw, Swords, Trash2, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { JSX } from "react";
import { findCompetitors, loadCompetitorKeywords, loadKeywordGap } from "@/actions/competitors";
import { addCompetitor, removeCompetitor } from "@/actions/sites";
import { InlineAddForm } from "@/components/features/forms/InlineAddForm";
import { KeywordPickerTable, type PickerRow } from "@/components/features/keywords/KeywordPickerTable";
import { ActionButton, ConfirmActionButton } from "@/components/shared/ActionButton";
import { Callout, IntegrationNotice } from "@/components/shared/Callout";
import { EmptyState } from "@/components/shared/EmptyState";
import { ExternalLink } from "@/components/shared/ExternalLink";
import { PageHeader } from "@/components/shared/PageHeader";
import { SegmentedLinks } from "@/components/shared/SegmentedLinks";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { db } from "@/lib/db";
import { integrationState } from "@/lib/integrations/status";
import { CompetitorSuggestionsSchema, DomainKeywordsResultSchema, KeywordGapResultSchema } from "@/lib/research";
import { getSite } from "@/lib/sites";
import { cn, formatDate, formatDecimal, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Competitors" };

type View = "keywords" | "gap";

const VIEW_COPY: Record<View, { kind: string; empty: string; load: string }> = {
  keywords: {
    kind: "competitor_keywords",
    empty: "Load the keywords that bring this competitor the most Google traffic.",
    load: "Load their keywords",
  },
  gap: {
    kind: "keyword_gap",
    empty: "Find keywords this competitor ranks for on page 1 where you're missing or far behind.",
    load: "Find keyword gap",
  },
};

type CompetitorData = { rows: PickerRow[] | null; summary: string | null; parseFailed: boolean };

/** Reads a saved competitor research result back into table rows. */
function readCompetitorData(view: View, research: ResearchQuery | null): CompetitorData {
  if (!research) return { rows: null, summary: null, parseFailed: false };
  if (view === "gap") {
    const parsed = KeywordGapResultSchema.safeParse(research.results);
    return parsed.success ? { rows: parsed.data, summary: null, parseFailed: false } : { rows: null, summary: null, parseFailed: true };
  }
  const parsed = DomainKeywordsResultSchema.safeParse(research.results);
  if (!parsed.success) return { rows: null, summary: null, parseFailed: true };
  const summary = `Ranks for about ${formatNumber(parsed.data.totalKeywords)} keywords, roughly ${formatNumber(parsed.data.estimatedTraffic)} visits a month from Google.`;
  return { rows: parsed.data.keywords, summary, parseFailed: false };
}

export default async function CompetitorsPage({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ siteId: string }>;
  searchParams: Promise<{ competitor?: string; view?: string }>;
}>): Promise<JSX.Element> {
  const [{ siteId }, query] = await Promise.all([params, searchParams]);
  const site = await getSite(siteId);
  const integrations = integrationState();
  const view: View = query.view === "gap" ? "gap" : "keywords";

  const [competitors, discovery, savedKeywords] = await Promise.all([
    db.competitor.findMany({ where: { siteId }, orderBy: { createdAt: "asc" } }),
    db.researchQuery.findFirst({ where: { siteId, kind: "competitor_discovery" }, orderBy: { createdAt: "desc" } }),
    db.keyword.findMany({ where: { siteId }, select: { keyword: true } }),
  ]);

  const selected = competitors.find((c) => c.id === query.competitor) ?? competitors[0] ?? null;

  return (
    <>
      <PageHeader
        title="Competitors"
        description="See which sites compete with you on Google, what they rank for, and which keywords they get that you don't."
      />

      {integrations.dataforseo ? null : (
        <div className="mb-6">
          <IntegrationNotice service="DataForSEO">Competitor keywords and traffic estimates come from DataForSEO.</IntegrationNotice>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <CompetitorList siteId={siteId} competitors={competitors} selectedId={selected?.id ?? null} view={view} />
        <SuggestionsCard
          siteId={siteId}
          domain={site.domain}
          discovery={discovery}
          added={new Set(competitors.map((c) => c.domain))}
          canSearch={integrations.dataforseo}
        />
      </div>

      <Card className="mt-6">
        {selected ? (
          <CompetitorDetail
            siteId={siteId}
            competitor={selected}
            view={view}
            savedKeywords={savedKeywords.map((k) => k.keyword)}
            canLoad={integrations.dataforseo}
          />
        ) : (
          <EmptyState
            icon={UsersRound}
            title="Add a competitor to compare"
            description="Once you add one, you'll see the keywords bringing them traffic and the ones you're missing."
          />
        )}
      </Card>
    </>
  );
}

function CompetitorList({
  siteId,
  competitors,
  selectedId,
  view,
}: Readonly<{ siteId: string; competitors: Competitor[]; selectedId: string | null; view: View }>): JSX.Element {
  return (
    <Card>
      <CardHeader title="Your competitors" description="Sites you want to watch. Up to 10 is plenty." />
      <CardContent className="space-y-4">
        <InlineAddForm
          id="add-competitor"
          label="Add a competitor's website"
          placeholder="competitor.com"
          buttonLabel="Add"
          successMessage="Competitor added"
          action={addCompetitor.bind(null, siteId)}
        />
        {competitors.length === 0 ? (
          <p className="text-sm text-muted-foreground">None yet. Add one above or pick from the suggestions.</p>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border">
            {competitors.map((c) => {
              const active = c.id === selectedId;
              return (
                <li key={c.id} className="flex items-center justify-between gap-2 py-1 pl-4 pr-1">
                  <Link
                    href={`/sites/${siteId}/competitors?competitor=${c.id}&view=${view}`}
                    aria-current={active ? "true" : undefined}
                    className={cn(
                      "min-h-11 min-w-0 flex-1 truncate py-3 text-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-0 md:py-2",
                      active && "font-medium text-link",
                    )}
                  >
                    {c.domain}
                  </Link>
                  <ConfirmActionButton
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${c.domain}`}
                    title={`Remove ${c.domain}?`}
                    description="Saved research about this competitor stays available if you add it again."
                    confirmLabel="Remove"
                    successMessage="Competitor removed"
                    action={removeCompetitor.bind(null, siteId, c.id)}
                  >
                    <Trash2 aria-hidden />
                  </ConfirmActionButton>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function SuggestionsCard({
  siteId,
  domain,
  discovery,
  added,
  canSearch,
}: Readonly<{ siteId: string; domain: string; discovery: ResearchQuery | null; added: Set<string>; canSearch: boolean }>): JSX.Element {
  const parsed = discovery ? CompetitorSuggestionsSchema.safeParse(discovery.results) : null;
  const suggestions = parsed?.success ? parsed.data.slice(0, 12) : [];
  const description = discovery
    ? `Sites ranking for the same searches as ${domain}, found ${formatDate(discovery.createdAt)}. Skip giants like Wikipedia or Amazon.`
    : `Find the sites that rank for the same searches as ${domain}.`;

  let body: JSX.Element;
  if (parsed && !parsed.success) {
    body = <Callout tone="danger">Couldn&apos;t read the saved suggestions. Refresh them.</Callout>;
  } else if (suggestions.length === 0) {
    body = <p className="text-sm text-muted-foreground">{discovery ? "No overlapping sites found." : "No suggestions yet."}</p>;
  } else {
    body = (
      <ul className="divide-y divide-border">
        {suggestions.map((s) => (
          <li key={s.domain} className="flex items-center justify-between gap-4 py-2 text-sm">
            <div className="min-w-0">
              <p className="truncate font-medium">{s.domain}</p>
              <p className="text-xs text-muted-foreground">
                {formatNumber(s.sharedKeywords)} shared keywords · avg. position {formatDecimal(s.avgPosition)}
              </p>
            </div>
            {added.has(s.domain) ? (
              <Badge variant="success">Added</Badge>
            ) : (
              <ActionButton
                variant="ghost"
                size="sm"
                action={addCompetitor.bind(null, siteId, s.domain)}
                successMessage={`Added ${s.domain}`}
                aria-label={`Add ${s.domain} as a competitor`}
              >
                <Plus aria-hidden /> Add
              </ActionButton>
            )}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <Card>
      <CardHeader
        title="Suggested competitors"
        description={description}
        actions={
          <ActionButton
            variant={discovery ? "outline" : "default"}
            size="sm"
            action={findCompetitors.bind(null, siteId)}
            successMessage="Suggestions updated"
            pendingLabel="Searching…"
            disabled={!canSearch}
          >
            {discovery ? <RefreshCw aria-hidden /> : <Swords aria-hidden />}
            {discovery ? "Refresh" : "Find competitors"}
          </ActionButton>
        }
      />
      <CardContent>{body}</CardContent>
    </Card>
  );
}

async function CompetitorDetail({
  siteId,
  competitor,
  view,
  savedKeywords,
  canLoad,
}: Readonly<{ siteId: string; competitor: Competitor; view: View; savedKeywords: string[]; canLoad: boolean }>): Promise<JSX.Element> {
  const copy = VIEW_COPY[view];
  const research = await db.researchQuery.findFirst({
    where: { siteId, kind: copy.kind, input: competitor.domain },
    orderBy: { createdAt: "desc" },
  });
  const data = readCompetitorData(view, research);
  const loadAction = view === "gap" ? loadKeywordGap.bind(null, siteId, competitor.id) : loadCompetitorKeywords.bind(null, siteId, competitor.id);
  const base = `/sites/${siteId}/competitors?competitor=${competitor.id}`;
  const description = research ? [data.summary, `Data from ${formatDate(research.createdAt)}.`].filter(Boolean).join(" ") : copy.empty;

  return (
    <>
      <CardHeader
        title={competitor.domain}
        description={description}
        actions={
          <ActionButton
            variant={research ? "outline" : "default"}
            size="sm"
            action={loadAction}
            successMessage="Competitor data loaded"
            pendingLabel="Loading…"
            disabled={!canLoad}
          >
            <RefreshCw aria-hidden />
            {research ? "Refresh data" : copy.load}
          </ActionButton>
        }
      />
      <CardContent className="space-y-4">
        <SegmentedLinks
          label="Competitor view"
          options={[
            { href: `${base}&view=keywords`, label: "Their top keywords", active: view === "keywords" },
            { href: `${base}&view=gap`, label: "Keywords you're missing", active: view === "gap" },
          ]}
        />
        {data.parseFailed ? <Callout tone="danger">Couldn&apos;t read the saved data. Refresh it.</Callout> : null}
        {data.rows ? (
          <KeywordPickerTable siteId={siteId} rows={data.rows} source="COMPETITOR" savedKeywords={savedKeywords} showCompetitorRanking />
        ) : null}
        {research ? null : (
          <p className="text-sm text-muted-foreground">
            Nothing loaded yet. Each load is a paid DataForSEO request, and the result is saved so you can come back to it for free.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Traffic numbers are estimates from ranking positions. Nobody can see a competitor&apos;s real analytics. Visit{" "}
          <ExternalLink href={`https://${competitor.domain}`}>{competitor.domain}</ExternalLink> to see their pages.
        </p>
      </CardContent>
    </>
  );
}
