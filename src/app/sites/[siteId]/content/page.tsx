import { FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { JSX } from "react";
import { RewriteForm } from "@/components/features/content/RewriteForm";
import { IntegrationNotice } from "@/components/shared/Callout";
import { DraftStatusBadge } from "@/components/shared/DraftStatusBadge";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { db } from "@/lib/db";
import { integrationState } from "@/lib/integrations/status";
import { getSite } from "@/lib/sites";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Content" };

export default async function ContentPage({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ siteId: string }>;
  searchParams: Promise<{ keyword?: string }>;
}>): Promise<JSX.Element> {
  const [{ siteId }, query] = await Promise.all([params, searchParams]);
  const site = await getSite(siteId);
  const integrations = integrationState();
  const defaultKeyword = (query.keyword ?? "").slice(0, 120);

  const [drafts, keywords] = await Promise.all([
    db.contentDraft.findMany({
      where: { siteId },
      select: { id: true, targetKeyword: true, url: true, h1: true, status: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    db.keyword.findMany({
      where: { siteId },
      select: { keyword: true },
      orderBy: { searchVolume: { sort: "desc", nulls: "last" } },
      take: 200,
    }),
  ]);

  return (
    <>
      <PageHeader
        title="Content"
        description="Rewrite a page so it ranks on Google and gets quoted by AI assistants. You review every draft before anything changes on your site."
      />

      {integrations.openai ? null : (
        <div className="mb-6">
          <IntegrationNotice service="OpenAI">Add your OpenAI API key to write drafts.</IntegrationNotice>
        </div>
      )}

      <Card className="mb-6">
        <CardHeader
          title="Rewrite a page"
          description="The writer keeps your facts, adds a direct answer near the top, clear headings, and an FAQ. Where it needs a fact only you know, it leaves an [ADD: …] note."
        />
        <CardContent>
          <RewriteForm
            key={defaultKeyword}
            siteId={siteId}
            domain={site.domain}
            keywords={keywords.map((k) => k.keyword)}
            defaultKeyword={defaultKeyword}
            disabled={!integrations.openai}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader title="Drafts" />
        <CardContent>
          {drafts.length === 0 ? (
            <EmptyState icon={FileText} title="No drafts yet" description="Your rewritten pages will appear here, ready to review and copy." />
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>Draft</TH>
                  <TH>Keyword</TH>
                  <TH>Status</TH>
                  <TH>Created</TH>
                </TR>
              </THead>
              <TBody>
                {drafts.map((d) => (
                  <TR key={d.id}>
                    <TD className="max-w-sm">
                      <Link href={`/sites/${siteId}/content/${d.id}`} className="block truncate font-medium text-link hover:underline">
                        {d.h1}
                      </Link>
                      {d.url ? <span className="block truncate text-xs text-muted-foreground">{d.url}</span> : null}
                    </TD>
                    <TD className="max-w-[12rem] truncate">{d.targetKeyword}</TD>
                    <TD>
                      <DraftStatusBadge status={d.status} />
                    </TD>
                    <TD className="whitespace-nowrap text-muted-foreground">{formatDate(d.createdAt)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
