import type { JSX } from "react";
import { ExternalLink } from "@/components/shared/ExternalLink";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import type { Cannibalization, DecliningPage } from "@/lib/seo/insights";
import { formatDecimal, formatNumber, truncate } from "@/lib/utils";

function pathOf(url: string): string {
  try {
    const { pathname, search } = new URL(url);
    return `${pathname}${search}`;
  } catch {
    return url;
  }
}

function PageLink({ url }: Readonly<{ url: string }>): JSX.Element {
  return (
    <ExternalLink href={url} className="max-w-full">
      <span className="truncate">{truncate(pathOf(url), 60)}</span>
    </ExternalLink>
  );
}

/** Early warnings from Search Console: pages losing traffic, and pages competing with each other. */
export function SearchInsights({
  days,
  declining,
  competing,
}: Readonly<{ days: number; declining: DecliningPage[] | null; competing: Cannibalization[] | null }>): JSX.Element {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader
          title="Pages losing clicks"
          description={`Lost 30% or more of their Google clicks compared with the ${days} days before. Check whether a competitor overtook you or the page needs updating.`}
        />
        <CardContent>
          {declining === null || declining.length === 0 ? (
            <p className="text-sm text-muted-foreground">No page lost a big share of its clicks in this period.</p>
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>Page</TH>
                  <TH className="text-right">Clicks</TH>
                  <TH className="text-right">Change</TH>
                  <TH className="text-right">Position</TH>
                </TR>
              </THead>
              <TBody>
                {declining.map((row) => (
                  <TR key={row.page}>
                    <TD className="max-w-[16rem]">
                      <PageLink url={row.page} />
                    </TD>
                    <TD className="text-right tabular-nums">
                      {formatNumber(row.clicksBefore)} → {formatNumber(row.clicksNow)}
                    </TD>
                    <TD className="text-right tabular-nums text-danger">{row.change}%</TD>
                    <TD className="text-right tabular-nums">
                      {formatDecimal(row.positionBefore)} → {formatDecimal(row.positionNow)}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title="Pages competing for the same search"
          description="Google splits its attention between two or more of your pages for these searches, so neither ranks as well as one strong page would. Merge them, or make one the main page and link to it from the others."
        />
        <CardContent>
          {competing === null || competing.length === 0 ? (
            <p className="text-sm text-muted-foreground">None found. Each search mostly leads to one of your pages.</p>
          ) : (
            <ul className="divide-y divide-border">
              {competing.map((item) => (
                <li key={item.query} className="space-y-2 py-3 text-sm">
                  <p className="flex items-center justify-between gap-4">
                    <span className="truncate font-medium">{item.query}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{formatNumber(item.impressions)} shown</span>
                  </p>
                  <ul className="space-y-1">
                    {item.pages.map((p) => (
                      <li key={p.page} className="flex items-center justify-between gap-4">
                        <span className="min-w-0">
                          <PageLink url={p.page} />
                        </span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          position {formatDecimal(p.position)} · {formatNumber(p.impressions)} shown
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
