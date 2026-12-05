import { ArrowRight, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { JSX } from "react";
import { deleteSite } from "@/actions/sites";
import { IndexNowCard } from "@/components/features/sites/IndexNowCard";
import { SiteForm } from "@/components/features/sites/SiteForm";
import { ConfirmActionButton } from "@/components/shared/ActionButton";
import { Callout } from "@/components/shared/Callout";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { db } from "@/lib/db";
import { googleConnection, listSearchConsoleProperties } from "@/lib/integrations/google";
import { IndexNowSubmissionSchema } from "@/lib/research";
import { settle } from "@/lib/result";
import { getSite } from "@/lib/sites";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({ params }: Readonly<{ params: Promise<{ siteId: string }> }>): Promise<JSX.Element> {
  const { siteId } = await params;
  const site = await getSite(siteId);
  const google = googleConnection();
  const [properties, competitorCount, lastIndexNow] = await Promise.all([
    google.connected ? settle(listSearchConsoleProperties(), "settings:gsc") : null,
    db.competitor.count({ where: { siteId } }),
    db.researchQuery.findFirst({ where: { siteId, kind: "indexnow_submission" }, orderBy: { createdAt: "desc" } }),
  ]);
  const sentPages = IndexNowSubmissionSchema.safeParse(lastIndexNow?.results);
  const lastSent = lastIndexNow && sentPages.success ? { at: lastIndexNow.createdAt, pages: sentPages.data.sent } : null;

  return (
    <>
      <PageHeader title="Settings" description={`Details about ${site.domain} that every feature uses.`} />

      {properties && !properties.ok ? (
        <Callout tone="warning" title="Couldn't list your Search Console properties" className="mb-6">
          {properties.error}
        </Callout>
      ) : null}

      <div className="space-y-6">
        <Card>
          <CardHeader title="Website details" description="Brand names are how AI visibility spots mentions of you, so list every name people use." />
          <CardContent>
            <SiteForm
              siteId={siteId}
              defaultValues={{
                name: site.name,
                domain: site.domain,
                brandName: site.brandName,
                brandAliases: site.brandAliases.join(", "),
                description: site.description ?? "",
                country: site.country,
                languageCode: site.languageCode,
                gscProperty: site.gscProperty ?? "",
                ga4PropertyId: site.ga4PropertyId ?? "",
              }}
              gscProperties={properties?.ok ? properties.value.map((p) => p.siteUrl) : []}
              serviceAccountEmail={google.email}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title="Competitors"
            description={`${competitorCount} added. They're used for keyword gaps and to spot who AI assistants recommend instead of you.`}
            actions={
              <Link
                href={`/sites/${siteId}/competitors`}
                className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap text-sm text-link hover:underline md:min-h-0"
              >
                Manage competitors <ArrowRight aria-hidden className="size-4" />
              </Link>
            }
          />
        </Card>

        <IndexNowCard siteId={siteId} domain={site.domain} indexNowKey={site.indexNowKey} lastSent={lastSent} />

        <Card className="border-destructive/40">
          <CardHeader
            title="Delete this website"
            description="Removes the website and everything saved for it: keywords, rankings, audits, drafts, and AI checks. Your live site isn't touched."
            actions={
              <ConfirmActionButton
                variant="destructive"
                title={`Delete ${site.domain}?`}
                description="All saved data for this website will be permanently deleted. This can't be undone."
                confirmLabel="Delete website"
                successMessage="Website deleted"
                redirectTo="/sites"
                action={deleteSite.bind(null, siteId)}
              >
                <Trash2 aria-hidden /> Delete website
              </ConfirmActionButton>
            }
          />
        </Card>
      </div>
    </>
  );
}
