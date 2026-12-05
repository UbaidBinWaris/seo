import type { Competitor, ResearchQuery, Site } from "@prisma/client";
import { Plus, RefreshCw, ScanSearch, Swords, Trash2, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { JSX } from "react";
import { findCompetitors, scanCompetitor } from "@/actions/competitors";
import { addCompetitor, removeCompetitor } from "@/actions/sites";
import { InlineAddForm } from "@/components/features/forms/InlineAddForm";
import { KeywordPickerTable } from "@/components/features/keywords/KeywordPickerTable";
import { ActionButton, ConfirmActionButton } from "@/components/shared/ActionButton";
import { Callout, IntegrationNotice } from "@/components/shared/Callout";
import { EmptyState } from "@/components/shared/EmptyState";
import { ExternalLink } from "@/components/shared/ExternalLink";
import { PageHeader } from "@/components/shared/PageHeader";
import { SegmentedLinks } from "@/components/shared/SegmentedLinks";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { getTopQueries } from "@/lib/analytics";
import { SCAN_PAGE_LIMIT } from "@/lib/competitor-research";
import { db } from "@/lib/db";
import { integrationState } from "@/lib/integrations/status";
import { CompetitorScanResultSchema, CompetitorSuggestionsSchema, type CompetitorSuggestion } from "@/lib/research";
import { settle } from "@/lib/result";
import { findKeywordGaps } from "@/lib/seo/gap";
import { getSite } from "@/lib/sites";
import { cn, formatDate, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Competitors" };

type View = "topics" | "gap";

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
  const view: View = query.view === "gap" ? "gap" : "topics";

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
        description="See who AI assistants recommend instead of you, which searches their pages target, and which of those you don't cover yet."
      />

      {integrations.openai ? null : (
        <div className="mb-6">
          <IntegrationNotice service="OpenAI">Finding competitors and reading their pages uses the AI.</IntegrationNotice>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
        <CompetitorList siteId={siteId} competitors={competitors} selectedId={selected?.id ?? null} view={view} />
        <SuggestionsCard
          siteId={siteId}
          discovery={discovery}
          added={new Set(competitors.map((c) => c.domain))}
          canSearch={integrations.openai}
        />
      </div>

      <Card className="mt-6">
        {selected ? (
          <CompetitorDetail
            site={site}
            competitor={selected}
            view={view}
            savedKeywords={savedKeywords.map((k) => k.keyword)}
            canScan={integrations.openai}
            canUseSearchConsole={integrations.google}
          />
        ) : (
          <EmptyState
            level={2}
            icon={UsersRound}
            title="Add a competitor to compare"
            description="Once you add one, you can read their site to see which searches they target and which ones you're missing."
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

function suggestionDetail(s: CompetitorSuggestion): string {
  if (s.source === "ai_search") return "Named by ChatGPT as a competitor";
  const questions = s.prompts === 1 ? "1 of your questions" : `${s.prompts} of your questions`;
  return `Cited ${formatNumber(s.citations)} times in AI answers to ${questions}`;
}

function SuggestionsCard({
  siteId,
  discovery,
  added,
  canSearch,
}: Readonly<{ siteId: string; discovery: ResearchQuery | null; added: Set<string>; canSearch: boolean }>): JSX.Element {
  const parsed = discovery ? CompetitorSuggestionsSchema.safeParse(discovery.results) : null;
  const suggestions = parsed?.success ? parsed.data : [];
  const description = discovery
    ? `Sites ChatGPT cites or recommends for your market, found ${formatDate(discovery.createdAt)}.`
    : "Find the sites ChatGPT cites and recommends instead of you. Run AI visibility checks first for the best suggestions.";

  let body: JSX.Element;
  if (parsed && !parsed.success) {
    body = <Callout tone="danger">Couldn&apos;t read the saved suggestions. Refresh them.</Callout>;
  } else if (suggestions.length === 0) {
    body = <p className="text-sm text-muted-foreground">{discovery ? "No competing sites found." : "No suggestions yet."}</p>;
  } else {
    body = (
      <ul className="divide-y divide-border">
        {suggestions.map((s) => (
          <li key={s.domain} className="flex items-center justify-between gap-4 py-2 text-sm">
            <div className="min-w-0">
              <p className="truncate font-medium">{s.domain}</p>
              <p className="text-xs text-muted-foreground">{suggestionDetail(s)}</p>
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

/** Everything that shows you already cover a topic: tracked keywords, searches you rank for, and your page titles. */
async function yourCoverage(site: Site, savedKeywords: string[], canUseSearchConsole: boolean): Promise<{ phrases: string[]; sources: string[] }> {
  const [queries, audit] = await Promise.all([
    canUseSearchConsole && site.gscProperty ? settle(getTopQueries(site.gscProperty, 90, 25_000), "competitors:gsc") : null,
    db.job.findFirst({
      where: { siteId: site.id, type: "AUDIT", status: "SUCCEEDED" },
      orderBy: { createdAt: "desc" },
      select: { auditPages: { select: { title: true } } },
    }),
  ]);
  const ranked = queries?.ok ? queries.value.filter((q) => q.position <= 20).map((q) => q.query) : [];
  const titles = audit?.auditPages.flatMap((p) => (p.title ? [p.title] : [])) ?? [];
  const sources = [
    savedKeywords.length > 0 ? "your tracked keywords" : null,
    ranked.length > 0 ? "searches you rank in the top 20 for" : null,
    titles.length > 0 ? "your page titles from the last audit" : null,
  ].filter((s): s is string => s !== null);
  return { phrases: [...savedKeywords, ...ranked, ...titles], sources };
}

async function CompetitorDetail({
  site,
  competitor,
  view,
  savedKeywords,
  canScan,
  canUseSearchConsole,
}: Readonly<{
  site: Site;
  competitor: Competitor;
  view: View;
  savedKeywords: string[];
  canScan: boolean;
  canUseSearchConsole: boolean;
}>): Promise<JSX.Element> {
  const research = await db.researchQuery.findFirst({
    where: { siteId: site.id, kind: "competitor_keywords", input: competitor.domain },
    orderBy: { createdAt: "desc" },
  });
  const parsed = research ? CompetitorScanResultSchema.safeParse(research.results) : null;
  const scan = parsed?.success ? parsed.data : null;
  const coverage = scan && view === "gap" ? await yourCoverage(site, savedKeywords, canUseSearchConsole) : null;
  const rows = scan ? (coverage ? findKeywordGaps(scan.keywords, coverage.phrases) : scan.keywords) : null;
  const base = `/sites/${site.id}/competitors?competitor=${competitor.id}`;

  let description = `Read up to ${SCAN_PAGE_LIMIT} of their pages to see which searches each one targets.`;
  if (scan && research) {
    description = `${formatNumber(scan.keywords.length)} searches found on ${formatNumber(scan.pagesScanned)} pages, scanned ${formatDate(research.createdAt)}.`;
  }

  return (
    <>
      <CardHeader
        title={competitor.domain}
        description={description}
        actions={
          <ActionButton
            variant={research ? "outline" : "default"}
            size="sm"
            action={scanCompetitor.bind(null, site.id, competitor.id)}
            successMessage="Competitor scanned"
            pendingLabel="Reading their pages…"
            disabled={!canScan}
          >
            {research ? <RefreshCw aria-hidden /> : <ScanSearch aria-hidden />}
            {research ? "Scan again" : "Scan their site"}
          </ActionButton>
        }
      />
      <CardContent className="space-y-4">
        <SegmentedLinks
          label="Competitor view"
          options={[
            { href: `${base}&view=topics`, label: "Their topics", active: view === "topics" },
            { href: `${base}&view=gap`, label: "Topics you're missing", active: view === "gap" },
          ]}
        />
        {parsed && !parsed.success ? <Callout tone="danger">Couldn&apos;t read the saved scan. Scan again.</Callout> : null}
        {coverage && scan && rows ? (
          <p className="max-w-prose text-sm text-muted-foreground">
            {formatNumber(rows.length)} of their {formatNumber(scan.keywords.length)} searches aren&apos;t covered by{" "}
            {coverage.sources.length > 0 ? coverage.sources.join(", ") : "anything yet"}.
            {coverage.sources.length < 3 ? " Track keywords, run a site audit, and link Search Console for a fuller comparison." : null}
          </p>
        ) : null}
        {rows ? (
          <KeywordPickerTable siteId={site.id} rows={rows} source="COMPETITOR" savedKeywords={savedKeywords} showCompetitorPage />
        ) : null}
        {research ? null : (
          <p className="text-sm text-muted-foreground">
            Nothing scanned yet. A scan takes about a minute and costs a fraction of a cent in OpenAI usage. It&apos;s saved, so you can come back to it.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Searches are what the AI reads their pages as targeting; counts are Bing&apos;s. Nobody can see a competitor&apos;s real traffic. Visit{" "}
          <ExternalLink href={`https://${competitor.domain}`}>{competitor.domain}</ExternalLink> to see their pages.
        </p>
      </CardContent>
    </>
  );
}
