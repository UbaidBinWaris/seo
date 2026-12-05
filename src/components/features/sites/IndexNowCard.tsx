import { KeyRound, Send } from "lucide-react";
import type { JSX } from "react";
import { createIndexNowKey, sendPagesToIndexNow } from "@/actions/indexnow";
import { ActionButton } from "@/components/shared/ActionButton";
import { CopyButton } from "@/components/shared/CopyButton";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { formatDate, formatNumber } from "@/lib/utils";

/** Set-up and sending for IndexNow: instant "this page changed" pings to Bing and friends. */
export function IndexNowCard({
  siteId,
  domain,
  indexNowKey,
  lastSent,
}: Readonly<{ siteId: string; domain: string; indexNowKey: string | null; lastSent: { at: Date; pages: number } | null }>): JSX.Element {
  const description =
    "Tells Bing the moment you publish or update pages, instead of waiting for it to crawl. Bing's index feeds Copilot and ChatGPT search, so it helps you show up in AI answers sooner. Free.";

  if (!indexNowKey) {
    return (
      <Card>
        <CardHeader
          title="IndexNow"
          description={description}
          actions={
            <ActionButton size="sm" variant="outline" action={createIndexNowKey.bind(null, siteId)} successMessage="Key created">
              <KeyRound aria-hidden /> Create a key
            </ActionButton>
          }
        />
      </Card>
    );
  }

  const fileName = `${indexNowKey}.txt`;
  return (
    <Card>
      <CardHeader
        title="IndexNow"
        description={description}
        actions={
          <ActionButton
            size="sm"
            action={sendPagesToIndexNow.bind(null, siteId)}
            successMessage="Pages sent to IndexNow"
            pendingLabel="Sending…"
          >
            <Send aria-hidden /> Send all pages
          </ActionButton>
        }
      />
      <CardContent className="space-y-4 text-sm">
        <ol className="max-w-prose list-decimal space-y-2 pl-5">
          <li>
            Create a text file named <code className="rounded bg-muted px-1 py-0.5 text-xs">{fileName}</code> whose only
            content is the key below.
          </li>
          <li>
            Upload it to the top folder of your website, so it opens at{" "}
            <code className="break-all rounded bg-muted px-1 py-0.5 text-xs">https://{domain}/{fileName}</code> (or the www
            address, if that&apos;s where your site lives).
          </li>
          <li>Press &ldquo;Send all pages&rdquo;. Do it again whenever you publish or update pages.</li>
        </ol>
        <div className="flex flex-wrap items-center gap-2">
          <code className="break-all rounded bg-muted px-2 py-1 text-xs">{indexNowKey}</code>
          <CopyButton text={indexNowKey} label="Copy key" />
        </div>
        <p className="text-xs text-muted-foreground">
          {lastSent
            ? `Last sent ${formatDate(lastSent.at)}: ${formatNumber(lastSent.pages)} pages from your sitemap.`
            : "Nothing sent yet. Pages come from your sitemap (or your last site audit if there's no sitemap)."}
        </p>
      </CardContent>
    </Card>
  );
}
