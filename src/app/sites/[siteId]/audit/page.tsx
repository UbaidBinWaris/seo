import type { AuditPage } from "@prisma/client";
import { CircleAlert, CircleCheck, CircleDashed, CircleX, ScanSearch } from "lucide-react";
import type { Metadata } from "next";
import type { JSX } from "react";
import { runAudit } from "@/actions/audit";
import { ActionButton } from "@/components/shared/ActionButton";
import { Callout } from "@/components/shared/Callout";
import { EmptyState } from "@/components/shared/EmptyState";
import { ExternalLink } from "@/components/shared/ExternalLink";
import { JobProgress } from "@/components/shared/JobProgress";
import { PageHeader } from "@/components/shared/PageHeader";
import { SegmentedLinks } from "@/components/shared/SegmentedLinks";
import { StatCard } from "@/components/shared/StatCard";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { db } from "@/lib/db";
import { latestJobView } from "@/lib/jobs";
import { AuditMetaSchema, rateMetric, type AuditMeta, type Rating } from "@/lib/seo/audit-meta";
import { countBySeverity, readIssues, type AuditIssue, type AuditSeverity } from "@/lib/seo/html";
import { getSite } from "@/lib/sites";
import { AUDIT_PAGE_LIMIT } from "@/lib/tasks/audit";
import { formatDateTime, formatDecimal, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Site audit" };

const SEVERITY: Record<AuditSeverity, { label: string; plural: string; variant: BadgeVariant }> = {
  error: { label: "Error", plural: "Errors", variant: "danger" },
  warning: { label: "Warning", plural: "Warnings", variant: "warning" },
  info: { label: "Tip", plural: "Tips", variant: "info" },
};
const SEVERITY_ORDER: AuditSeverity[] = ["error", "warning", "info"];
const RATING_VARIANT: Record<Rating, BadgeVariant> = { good: "success", ok: "warning", poor: "danger" };
const RATING_LABEL: Record<Rating, string> = { good: "Good", ok: "Needs work", poor: "Poor" };

type Filter = AuditSeverity | "all";

function parseFilter(value: string | undefined): Filter {
  return value === "error" || value === "warning" || value === "info" ? value : "all";
}

function pathOf(url: string): string {
  try {
    return new URL(url).pathname || "/";
  } catch {
    return url;
  }
}

type PageWithIssues = AuditPage & { parsedIssues: AuditIssue[] };

/** Issue codes across all pages, most severe and most frequent first. */
function summarizeIssues(pages: PageWithIssues[]): { issue: AuditIssue; pages: number }[] {
  const byCode = new Map<string, { issue: AuditIssue; pages: number }>();
  for (const page of pages) {
    for (const issue of page.parsedIssues) {
      const entry = byCode.get(issue.code);
      if (entry) entry.pages += 1;
      else byCode.set(issue.code, { issue, pages: 1 });
    }
  }
  return [...byCode.values()].sort(
    (a, b) => SEVERITY_ORDER.indexOf(a.issue.severity) - SEVERITY_ORDER.indexOf(b.issue.severity) || b.pages - a.pages,
  );
}

export default async function AuditPageView({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ siteId: string }>;
  searchParams: Promise<{ show?: string }>;
}>): Promise<JSX.Element> {
  const [{ siteId }, query] = await Promise.all([params, searchParams]);
  const site = await getSite(siteId);
  const filter = parseFilter(query.show);

  const [jobView, lastAudit] = await Promise.all([
    latestJobView(siteId, "AUDIT"),
    db.job.findFirst({
      where: { siteId, type: "AUDIT", status: "SUCCEEDED" },
      orderBy: { createdAt: "desc" },
      include: { auditPages: true },
    }),
  ]);

  const runButton = (
    <ActionButton
      action={runAudit.bind(null, siteId)}
      successMessage="Audit started"
      pendingLabel="Starting…"
      disabled={jobView?.status === "RUNNING"}
      variant={lastAudit ? "outline" : "default"}
    >
      <ScanSearch aria-hidden /> {lastAudit ? "Run again" : "Run audit"}
    </ActionButton>
  );

  return (
    <>
      <PageHeader
        title="Site audit"
        description={`Checks up to ${AUDIT_PAGE_LIMIT} pages of ${site.domain} for problems that hold back Google rankings and AI answers.`}
        actions={lastAudit ? runButton : undefined}
      />
      <JobProgress job={jobView} label="Audit" />
      {lastAudit ? (
        <AuditResults siteId={siteId} audit={lastAudit} filter={filter} isLatest={jobView?.status === "SUCCEEDED"} />
      ) : (
        <Card>
          <EmptyState
            level={2}
            icon={ScanSearch}
            title="No audit yet"
            description="The audit reads your pages like Google and AI crawlers do. It takes 1-3 minutes and is free."
            action={jobView?.status === "RUNNING" ? undefined : runButton}
          />
        </Card>
      )}
    </>
  );
}

function AuditResults({
  siteId,
  audit,
  filter,
  isLatest,
}: Readonly<{
  siteId: string;
  audit: { createdAt: Date; meta: unknown; auditPages: AuditPage[] };
  filter: Filter;
  /** False when a newer audit is running or failed, so these results are older */
  isLatest: boolean;
}>): JSX.Element {
  const meta = AuditMetaSchema.safeParse(audit.meta);
  const pages: PageWithIssues[] = audit.auditPages
    .map((p) => ({ ...p, parsedIssues: readIssues(p.issues) }))
    .sort((a, b) => countBySeverity(b.parsedIssues).error - countBySeverity(a.parsedIssues).error || b.parsedIssues.length - a.parsedIssues.length);
  const totals = countBySeverity(pages.flatMap((p) => p.parsedIssues));
  const summary = summarizeIssues(pages);
  const visiblePages = filter === "all" ? pages : pages.filter((p) => p.parsedIssues.some((i) => i.severity === filter));
  const base = `/sites/${siteId}/audit`;

  return (
    <div className="space-y-6">
      {isLatest ? null : (
        <p className="text-sm text-muted-foreground">Showing results from the audit on {formatDateTime(audit.createdAt)}.</p>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Pages checked" value={formatNumber(pages.length)} />
        <StatCard label="Errors" value={formatNumber(totals.error)} hint="Fix these first" />
        <StatCard label="Warnings" value={formatNumber(totals.warning)} />
        <StatCard label="Tips" value={formatNumber(totals.info)} hint="Nice to have" />
      </div>

      {meta.success ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <CrawlerAccessCard meta={meta.data} />
          <SiteFilesCard meta={meta.data} />
          <SpeedCard meta={meta.data} />
        </div>
      ) : (
        <Callout tone="warning">Site-wide checks from this audit couldn&apos;t be read. Run the audit again.</Callout>
      )}

      <Card>
        <CardHeader title="Problems found" description="Each problem once, with how many pages have it." />
        <CardContent>
          {summary.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-success">
              <CircleCheck aria-hidden className="size-4" /> No problems found. Nice work.
            </p>
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>Type</TH>
                  <TH>Problem</TH>
                  <TH className="text-right">Pages</TH>
                </TR>
              </THead>
              <TBody>
                {summary.map(({ issue, pages: count }) => (
                  <TR key={issue.code}>
                    <TD>
                      <Badge variant={SEVERITY[issue.severity].variant}>{SEVERITY[issue.severity].label}</Badge>
                    </TD>
                    <TD className="min-w-[16rem]">{issue.message}</TD>
                    <TD className="text-right tabular-nums">{count}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title="Pages"
          description="Open a page to see exactly what to fix."
          actions={
            <SegmentedLinks
              label="Filter pages"
              options={[
                { href: base, label: "All", active: filter === "all" },
                ...SEVERITY_ORDER.map((s) => ({ href: `${base}?show=${s}`, label: SEVERITY[s].plural, active: filter === s })),
              ]}
            />
          }
        />
        <CardContent>
          {visiblePages.length === 0 ? (
            <p className="text-sm text-muted-foreground">No pages match this filter.</p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {visiblePages.map((page) => (
                <PageRow key={page.id} page={page} />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function PageRow({ page }: Readonly<{ page: PageWithIssues }>): JSX.Element {
  const counts = countBySeverity(page.parsedIssues);
  return (
    <li>
      <details className="group">
        <summary className="disclosure flex min-h-11 cursor-pointer items-center gap-4 px-4 py-3 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
          <span className="min-w-0 flex-1 truncate text-sm font-medium" title={page.url}>
            {pathOf(page.url)}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {page.statusCode >= 400 || page.statusCode === 0 ? <Badge variant="danger">HTTP {page.statusCode || "—"}</Badge> : null}
            {SEVERITY_ORDER.filter((s) => counts[s] > 0).map((s) => (
              <Badge key={s} variant={SEVERITY[s].variant}>
                {counts[s]} {(counts[s] === 1 ? SEVERITY[s].label : SEVERITY[s].plural).toLowerCase()}
              </Badge>
            ))}
            {page.parsedIssues.length === 0 ? <CircleCheck aria-label="No problems" className="size-4 text-success" /> : null}
          </span>
        </summary>
        <div className="space-y-4 border-t border-border bg-muted/20 px-4 py-4 text-sm">
          <ExternalLink href={page.url} className="break-all">
            {page.url}
          </ExternalLink>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr]">
            <dt className="text-muted-foreground">Title</dt>
            <dd>{page.title ?? <em className="text-danger">missing</em>}</dd>
            <dt className="text-muted-foreground">Description</dt>
            <dd>{page.metaDescription ?? <em className="text-danger">missing</em>}</dd>
            <dt className="text-muted-foreground">Main headings (H1)</dt>
            <dd className="tabular-nums">{page.h1Count}</dd>
            <dt className="text-muted-foreground">Words</dt>
            <dd className="tabular-nums">{formatNumber(page.wordCount)}</dd>
            <dt className="text-muted-foreground">Structured data</dt>
            <dd>{page.schemaTypes.length > 0 ? page.schemaTypes.join(", ") : "None"}</dd>
          </dl>
          {page.parsedIssues.length > 0 ? (
            <ul className="space-y-2">
              {page.parsedIssues.map((issue) => (
                <li key={issue.code} className="flex items-start gap-2">
                  <Badge variant={SEVERITY[issue.severity].variant} className="mt-0.5">
                    {SEVERITY[issue.severity].label}
                  </Badge>
                  <span>{issue.message}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </details>
    </li>
  );
}

function CrawlerAccessCard({ meta }: Readonly<{ meta: AuditMeta }>): JSX.Element {
  const blockedSearch = meta.crawlers.filter((c) => c.purpose === "search" && c.blocked);
  return (
    <Card className="xl:col-span-2">
      <CardHeader
        title="Who can read your site"
        description="From your robots.txt. Search bots decide whether Google and AI assistants can show and cite you. Training bots only collect data for future AI models; blocking those is your call."
      />
      <CardContent className="space-y-4">
        {blockedSearch.length > 0 ? (
          <Callout tone="danger" title="You're hidden from some AI answers">
            {blockedSearch.map((c) => c.agent).join(", ")} {blockedSearch.length === 1 ? "is" : "are"} blocked in robots.txt, so{" "}
            {blockedSearch.length === 1 ? "that engine" : "those engines"} can&apos;t cite your pages.
          </Callout>
        ) : null}
        <Table>
          <THead>
            <TR>
              <TH>Bot</TH>
              <TH>Used for</TH>
              <TH>Type</TH>
              <TH>Access</TH>
            </TR>
          </THead>
          <TBody>
            {meta.crawlers.map((c) => (
              <TR key={c.agent}>
                <TD className="font-medium">{c.agent}</TD>
                <TD className="text-muted-foreground">{c.owner}</TD>
                <TD>{c.purpose === "search" ? "Search & answers" : "AI training"}</TD>
                <TD>
                  {c.blocked ? (
                    <Badge variant={c.purpose === "search" ? "danger" : "muted"}>
                      <CircleX aria-hidden className="size-3" /> Blocked
                    </Badge>
                  ) : (
                    <Badge variant="success">
                      <CircleCheck aria-hidden className="size-3" /> Allowed
                    </Badge>
                  )}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function FileStatusIcon({ found, optional }: Readonly<{ found: boolean; optional: boolean }>): JSX.Element {
  if (found) return <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />;
  if (optional) return <CircleDashed aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />;
  return <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />;
}

function FileStatus({
  found,
  name,
  why,
  optional = false,
}: Readonly<{ found: boolean; name: string; why: string; optional?: boolean }>): JSX.Element {
  let state = "missing";
  if (found) state = "found";
  else if (optional) state = "not added (optional)";
  return (
    <li className="flex items-start gap-3">
      <FileStatusIcon found={found} optional={optional} />
      <div>
        <p className="font-medium">
          {name} <span className="font-normal text-muted-foreground">{state}</span>
        </p>
        <p className="text-muted-foreground">{why}</p>
      </div>
    </li>
  );
}

function SiteFilesCard({ meta }: Readonly<{ meta: AuditMeta }>): JSX.Element {
  return (
    <Card>
      <CardHeader title="Site files" />
      <CardContent>
        <ul className="space-y-4 text-sm">
          <FileStatus found={meta.robotsFound} name="robots.txt" why="Tells search engines and AI bots what they may read." />
          <FileStatus found={meta.sitemapFound} name="Sitemap" why="Lists your pages so Google finds new ones quickly." />
          <FileStatus
            found={meta.llmsTxtFound}
            name="llms.txt"
            optional
            why="A Markdown summary of your site for AI tools. No major AI search engine has said it reads one, so it won't move rankings or citations. Add it only if it's quick."
          />
        </ul>
      </CardContent>
    </Card>
  );
}

function Metric({
  label,
  value,
  rating,
}: Readonly<{ label: string; value: string; rating: Rating | null }>): JSX.Element {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex items-center gap-2">
        <span className="tabular-nums">{value}</span>
        {rating ? <Badge variant={RATING_VARIANT[rating]}>{RATING_LABEL[rating]}</Badge> : null}
      </dd>
    </div>
  );
}

function SpeedCard({ meta }: Readonly<{ meta: AuditMeta }>): JSX.Element {
  const ps = meta.pageSpeed;
  return (
    <Card className="xl:col-span-3">
      <CardHeader title="Speed on phones" description="Google's Lighthouse test of your home page. Slow pages rank lower and lose visitors." />
      <CardContent>
        {ps ? (
          <dl className="grid grid-cols-1 divide-y divide-border text-sm md:grid-cols-2 md:gap-x-8 md:divide-y-0">
            <Metric label="Performance score" value={ps.performance === null ? "—" : `${ps.performance}/100`} rating={ps.performance === null ? null : rateMetric("score", ps.performance)} />
            <Metric label="SEO score" value={ps.seo === null ? "—" : `${ps.seo}/100`} rating={ps.seo === null ? null : rateMetric("score", ps.seo)} />
            <Metric
              label="Main content loads in (LCP)"
              value={ps.lcpMs === null ? "—" : `${formatDecimal(ps.lcpMs / 1000)} s`}
              rating={ps.lcpMs === null ? null : rateMetric("lcpMs", ps.lcpMs)}
            />
            <Metric label="Layout jumping (CLS)" value={ps.cls === null ? "—" : formatDecimal(ps.cls, 2)} rating={ps.cls === null ? null : rateMetric("cls", ps.cls)} />
            <Metric
              label="Page frozen while loading (TBT)"
              value={ps.tbtMs === null ? "—" : `${formatNumber(Math.round(ps.tbtMs))} ms`}
              rating={ps.tbtMs === null ? null : rateMetric("tbtMs", ps.tbtMs)}
            />
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">Speed test didn&apos;t run. {meta.pageSpeedError ?? "Unknown reason."}</p>
        )}
      </CardContent>
    </Card>
  );
}
