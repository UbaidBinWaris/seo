import type { DraftStatus } from "@prisma/client";
import { ArrowLeft, Check, RotateCcw, Rocket, Trash2, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { JSX } from "react";
import { deleteDraft, setDraftStatus } from "@/actions/content";
import { ActionButton, ConfirmActionButton } from "@/components/shared/ActionButton";
import { Callout } from "@/components/shared/Callout";
import { CopyButton } from "@/components/shared/CopyButton";
import { DraftStatusBadge } from "@/components/shared/DraftStatusBadge";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { db } from "@/lib/db";
import { buildDraftExports, findPlaceholders } from "@/lib/markdown";
import { RewriteSchema } from "@/lib/seo/rewrite";
import { getSite } from "@/lib/sites";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Draft" };

const FaqSchema = RewriteSchema.shape.faq;

function LengthBadge({ length, min, max }: Readonly<{ length: number; min: number; max: number }>): JSX.Element {
  const ok = length >= min && length <= max;
  return (
    <Badge variant={ok ? "success" : "warning"}>
      {length} characters{ok ? "" : `, aim for ${min}-${max}`}
    </Badge>
  );
}

function StatusActions({ siteId, draftId, status }: Readonly<{ siteId: string; draftId: string; status: DraftStatus }>): JSX.Element {
  const set = (next: DraftStatus) => setDraftStatus.bind(null, siteId, draftId, next);
  if (status === "DRAFT") {
    return (
      <>
        <ActionButton variant="ghost" action={set("REJECTED")} successMessage="Draft rejected">
          <X aria-hidden /> Reject
        </ActionButton>
        <ActionButton action={set("APPROVED")} successMessage="Draft approved">
          <Check aria-hidden /> Approve draft
        </ActionButton>
      </>
    );
  }
  if (status === "APPROVED") {
    return (
      <>
        <ActionButton variant="ghost" action={set("DRAFT")} successMessage="Moved back to review">
          <RotateCcw aria-hidden /> Back to review
        </ActionButton>
        <ActionButton action={set("PUBLISHED")} successMessage="Marked as published">
          <Rocket aria-hidden /> Mark as published
        </ActionButton>
      </>
    );
  }
  return (
    <ActionButton variant="outline" action={set("DRAFT")} successMessage="Moved back to review">
      <RotateCcw aria-hidden /> Back to review
    </ActionButton>
  );
}

export default async function DraftPage({
  params,
}: Readonly<{ params: Promise<{ siteId: string; draftId: string }> }>): Promise<JSX.Element> {
  const { siteId, draftId } = await params;
  const [site, draft] = await Promise.all([getSite(siteId), db.contentDraft.findFirst({ where: { id: draftId, siteId } })]);
  if (!draft) notFound();

  const faqParsed = FaqSchema.safeParse(draft.faq);
  const faq = faqParsed.success ? faqParsed.data : [];
  const exports = buildDraftExports({ h1: draft.h1, body: draft.body, faq });
  const placeholders = findPlaceholders(`${draft.body}\n${faq.map((f) => f.answer).join("\n")}`);
  const displayUrl = draft.url ?? `https://${site.domain}/…`;
  const contentBase = `/sites/${siteId}/content`;

  return (
    <>
      <Link href={contentBase} className="mb-4 inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground md:min-h-0">
        <ArrowLeft aria-hidden className="size-4" /> All drafts
      </Link>
      <PageHeader
        title={draft.h1}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <DraftStatusBadge status={draft.status} />
            <span>
              For &ldquo;{draft.targetKeyword}&rdquo; · {formatDateTime(draft.createdAt)} · {draft.model}
            </span>
          </span>
        }
        actions={
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <StatusActions siteId={siteId} draftId={draft.id} status={draft.status} />
          </div>
        }
      />

      {placeholders.length > 0 ? (
        <Callout tone="warning" title={`Fill in ${placeholders.length} detail${placeholders.length === 1 ? "" : "s"} before publishing`} className="mb-6">
          The writer never makes up facts. Replace each <code className="rounded bg-muted px-1">[ADD: …]</code> note with the real
          information: {placeholders.slice(0, 5).join("; ")}
          {placeholders.length > 5 ? "…" : "."}
        </Callout>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader
              title="Page content"
              description="Paste the HTML into your website editor's code/HTML view, or the Markdown into editors that accept it."
              actions={
                <div className="flex gap-2">
                  <CopyButton text={exports.html} label="Copy HTML" />
                  <CopyButton text={exports.markdown} label="Copy Markdown" />
                </div>
              }
            />
            <CardContent>
              {/* Safe: markdownToHtml escapes raw HTML and drops unsafe link protocols. */}
              <article className="draft-prose" dangerouslySetInnerHTML={{ __html: exports.previewHtml }} />
            </CardContent>
          </Card>

          {draft.originalText ? (
            <Card>
              <details>
                <summary className="disclosure flex min-h-11 cursor-pointer items-center px-6 py-4 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                  Show the original text
                </summary>
                <CardContent>
                  {draft.originalTitle ? <p className="mb-2 font-medium">{draft.originalTitle}</p> : null}
                  <p className="max-w-prose whitespace-pre-line text-sm text-muted-foreground">{draft.originalText}</p>
                </CardContent>
              </details>
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Google preview" description="How the page could look in search results." />
            <CardContent className="space-y-4">
              <div className="rounded-md border border-border bg-background p-4">
                <p className="truncate text-xs text-muted-foreground">{displayUrl}</p>
                <p className="mt-1 text-lg leading-snug text-link">{draft.metaTitle}</p>
                <p className="mt-1 text-sm text-muted-foreground">{draft.metaDescription}</p>
              </div>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-medium">Title tag</h3>
                  <CopyButton text={draft.metaTitle} label="Copy" />
                </div>
                <LengthBadge length={draft.metaTitle.length} min={30} max={60} />
              </div>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-medium">Meta description</h3>
                  <CopyButton text={draft.metaDescription} label="Copy" />
                </div>
                <LengthBadge length={draft.metaDescription.length} min={120} max={160} />
              </div>
            </CardContent>
          </Card>

          {draft.changeSummary.length > 0 ? (
            <Card>
              <CardHeader title="What changed and why" />
              <CardContent>
                <ul className="list-disc space-y-2 pl-5 text-sm">
                  {draft.changeSummary.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader
              title="FAQ structured data"
              description="Helps Google and AI assistants understand your Q&A. Paste it into the page's <head> or an HTML block."
              actions={<CopyButton text={`<script type="application/ld+json">\n${draft.jsonLd}\n</script>`} label="Copy code" />}
            />
            <CardContent>
              {faq.length === 0 ? (
                <p className="text-sm text-muted-foreground">No FAQ in this draft.</p>
              ) : (
                <pre className="max-h-64 overflow-auto rounded-md bg-muted p-4 text-xs">
                  <code>{draft.jsonLd}</code>
                </pre>
              )}
            </CardContent>
          </Card>

          <Card className="border-destructive/40">
            <CardHeader title="Delete draft" />
            <CardContent>
              <ConfirmActionButton
                variant="outline"
                className="border-destructive/40 text-danger hover:text-danger"
                title="Delete this draft?"
                description="This can't be undone. Your live website isn't affected."
                confirmLabel="Delete draft"
                successMessage="Draft deleted"
                redirectTo={contentBase}
                action={deleteDraft.bind(null, siteId, draft.id)}
              >
                <Trash2 aria-hidden /> Delete draft
              </ConfirmActionButton>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
