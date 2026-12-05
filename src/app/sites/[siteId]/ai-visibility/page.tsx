import type { AiCheck } from "@prisma/client";
import { MessageSquareText, Play, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { JSX } from "react";
import { deleteAiPrompt, runAiVisibility } from "@/actions/ai-visibility";
import { AiPromptsForm } from "@/components/features/ai-visibility/AiPromptsForm";
import { ActionButton, ConfirmActionButton } from "@/components/shared/ActionButton";
import { Callout, IntegrationNotice } from "@/components/shared/Callout";
import { EmptyState } from "@/components/shared/EmptyState";
import { ExternalLink } from "@/components/shared/ExternalLink";
import { JobProgress } from "@/components/shared/JobProgress";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { db } from "@/lib/db";
import { integrationState } from "@/lib/integrations/status";
import { latestJobView } from "@/lib/jobs";
import { summarizeVisibility } from "@/lib/seo/ai-visibility";
import { getSite } from "@/lib/sites";
import { AI_PROMPT_LIMIT, SAMPLES_PER_PROMPT } from "@/lib/tasks/ai-visibility";
import { formatDateTime, formatPercent, groupBy, urlBelongsToDomain } from "@/lib/utils";

export const metadata: Metadata = { title: "AI visibility" };

function countVariant(count: number, total: number): BadgeVariant {
  if (count === 0) return "danger";
  return count === total ? "success" : "warning";
}

/** Domains AI answers cite most often, other than your own: who the AI trusts on your topics. */
function topCitedDomains(checks: readonly AiCheck[], ownDomain: string, limit = 8): { domain: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const check of checks) {
    const domains = new Set(
      check.citedUrls.flatMap((url) => {
        try {
          return [new URL(url).hostname.replace(/^www\./, "")];
        } catch {
          return [];
        }
      }),
    );
    for (const domain of domains) {
      if (domain === ownDomain || domain.endsWith(`.${ownDomain}`)) continue;
      counts.set(domain, (counts.get(domain) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([domain, count]) => ({ domain, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export default async function AiVisibilityPage({ params }: Readonly<{ params: Promise<{ siteId: string }> }>): Promise<JSX.Element> {
  const { siteId } = await params;
  const site = await getSite(siteId);
  const integrations = integrationState();

  const [prompts, jobView, lastRun, competitorCount] = await Promise.all([
    db.aiPrompt.findMany({ where: { siteId }, orderBy: { createdAt: "asc" } }),
    latestJobView(siteId, "AI_VISIBILITY"),
    db.job.findFirst({
      where: { siteId, type: "AI_VISIBILITY", status: "SUCCEEDED" },
      orderBy: { createdAt: "desc" },
      include: { aiChecks: true },
    }),
    db.competitor.count({ where: { siteId } }),
  ]);

  const checks = lastRun?.aiChecks ?? [];
  const summary = summarizeVisibility(checks);
  const checksByPrompt = groupBy(checks, (c) => c.promptId);
  const competitorMentions = groupBy(
    checks.flatMap((c) => c.competitorsMentioned),
    (domain) => domain,
  );
  const topCompetitor = [...competitorMentions.entries()].sort((a, b) => b[1].length - a[1].length)[0];
  const citedDomains = topCitedDomains(checks, site.domain);
  const running = jobView?.status === "RUNNING";

  return (
    <>
      <PageHeader
        title="AI visibility"
        description={`Do ChatGPT-style assistants recommend ${site.brandName} when customers ask for what you offer? Each question is asked ${SAMPLES_PER_PROMPT} times because AI answers vary.`}
        actions={
          prompts.length > 0 ? (
            <ActionButton
              action={runAiVisibility.bind(null, siteId)}
              successMessage="AI check started"
              pendingLabel="Starting…"
              disabled={!integrations.openai || running}
            >
              <Play aria-hidden /> Run AI check
            </ActionButton>
          ) : undefined
        }
      />

      {integrations.openai ? null : (
        <div className="mb-6">
          <IntegrationNotice service="OpenAI">The check asks OpenAI&apos;s model, with live web search, your customers&apos; questions.</IntegrationNotice>
        </div>
      )}

      <JobProgress job={jobView} label="AI check" />

      {lastRun ? (
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Answers mentioning you" value={formatPercent(summary.mentionRate, 0)} hint={`Of ${summary.total} answers`} />
          <StatCard label="Answers linking to your site" value={formatPercent(summary.citationRate, 0)} hint="Cited as a source" />
          <StatCard
            label="Most-mentioned competitor"
            kind="text"
            value={topCompetitor ? topCompetitor[0] : "—"}
            hint={topCompetitor ? `In ${topCompetitor[1].length} answers` : competitorCount === 0 ? "Add competitors to compare" : "None mentioned"}
          />
          <StatCard label="Last checked" kind="text" value={formatDateTime(lastRun.createdAt)} hint="Run again after publishing changes" />
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader
              title="Questions"
              description={`${prompts.length} of ${AI_PROMPT_LIMIT}. Each run costs a few cents per question in OpenAI usage.`}
            />
            <CardContent>
              {prompts.length === 0 ? (
                <EmptyState
                  icon={MessageSquareText}
                  title="No questions yet"
                  description="Add the questions your customers would ask an AI assistant, or let the tool suggest some."
                />
              ) : (
                <ul className="divide-y divide-border rounded-md border border-border">
                  {prompts.map((prompt) => (
                    <PromptRow
                      key={prompt.id}
                      siteId={siteId}
                      prompt={prompt}
                      checks={checksByPrompt.get(prompt.id) ?? []}
                      domain={site.domain}
                      hasRun={lastRun !== null}
                    />
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Add questions" />
            <CardContent>
              <AiPromptsForm siteId={siteId} canSuggest={integrations.openai} />
            </CardContent>
          </Card>

          {citedDomains.length > 0 ? (
            <Card>
              <CardHeader title="Sites the AI cites instead" description="Getting mentioned on these sites is one of the fastest ways into AI answers." />
              <CardContent>
                <ul className="divide-y divide-border">
                  {citedDomains.map((d) => (
                    <li key={d.domain} className="flex items-center justify-between gap-4 py-2 text-sm">
                      <span className="truncate">{d.domain}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">{d.count} answers</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          <Callout tone="info" title="How to show up more">
            <ul className="mt-1 list-disc space-y-1 pl-4">
              <li>Answer each question directly on a page of your site.</li>
              <li>
                Use{" "}
                <Link href={`/sites/${siteId}/content`} className="text-link hover:underline">
                  Content
                </Link>{" "}
                to add clear answers and FAQs.
              </li>
              <li>
                Make sure AI search bots aren&apos;t blocked: see{" "}
                <Link href={`/sites/${siteId}/audit`} className="text-link hover:underline">
                  Site audit
                </Link>
                .
              </li>
              <li>Get listed or reviewed on the sites the AI already cites.</li>
            </ul>
          </Callout>
        </div>
      </div>
    </>
  );
}

function PromptRow({
  siteId,
  prompt,
  checks,
  domain,
  hasRun,
}: Readonly<{
  siteId: string;
  prompt: { id: string; prompt: string };
  checks: AiCheck[];
  domain: string;
  hasRun: boolean;
}>): JSX.Element {
  const mentioned = checks.filter((c) => c.brandMentioned).length;
  const cited = checks.filter((c) => c.siteCited).length;
  const competitors = [...new Set(checks.flatMap((c) => c.competitorsMentioned))];
  const sample = checks.find((c) => c.brandMentioned) ?? checks[0];

  return (
    <li className="px-4 py-3">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 pt-2 text-sm font-medium md:pt-1">{prompt.prompt}</p>
        <ConfirmActionButton
          variant="ghost"
          size="icon"
          aria-label={`Delete question: ${prompt.prompt}`}
          title="Delete this question?"
          description="Its past results are deleted too."
          confirmLabel="Delete"
          successMessage="Question deleted"
          action={deleteAiPrompt.bind(null, siteId, prompt.id)}
        >
          <Trash2 aria-hidden />
        </ConfirmActionButton>
      </div>

      {checks.length > 0 ? (
        <div className="mt-2 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={countVariant(mentioned, checks.length)}>
              Mentioned in {mentioned}/{checks.length}
            </Badge>
            <Badge variant={cited > 0 ? "success" : "muted"}>
              Linked in {cited}/{checks.length}
            </Badge>
            {competitors.map((c) => (
              <Badge key={c} variant="muted">
                {c} mentioned
              </Badge>
            ))}
          </div>
          {sample ? (
            <details className="rounded-md border border-border">
              <summary className="disclosure flex min-h-11 cursor-pointer items-center px-3 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-9">
                Read a sample answer
              </summary>
              <div className="space-y-3 border-t border-border p-3 text-sm">
                <p className="max-w-prose whitespace-pre-line">{sample.answer}</p>
                {sample.citedUrls.length > 0 ? (
                  <div>
                    <h4 className="text-xs font-medium text-muted-foreground">Sources</h4>
                    <ul className="mt-1 space-y-1">
                      {sample.citedUrls.slice(0, 8).map((url) => (
                        <li key={url} className="truncate">
                          <ExternalLink href={url} className={urlBelongsToDomain(url, domain) ? "font-medium text-success" : undefined}>
                            {url.replace(/^https?:\/\/(www\.)?/, "")}
                          </ExternalLink>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </details>
          ) : null}
        </div>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">{hasRun ? "Added after the last run." : "Not checked yet."}</p>
      )}
    </li>
  );
}
