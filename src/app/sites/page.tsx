import { Globe, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { JSX } from "react";
import { AppHeader } from "@/components/layout/AppHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { marketLabel } from "@/lib/markets";

export const metadata: Metadata = { title: "Websites" };

export default async function SitesPage(): Promise<JSX.Element> {
  const sites = await db.site.findMany({
    orderBy: { createdAt: "asc" },
    include: { _count: { select: { keywords: true, competitors: true, aiPrompts: true } } },
  });

  const addButton = (
    <Button asChild>
      <Link href="/sites/new">
        <Plus aria-hidden />
        Add website
      </Link>
    </Button>
  );

  return (
    <>
      <AppHeader current="sites" />
      <main id="main" className="mx-auto max-w-6xl px-4 py-8 md:px-8">
        <PageHeader title="Websites" description="Each website has its own keywords, competitors, audits and AI checks." actions={sites.length > 0 ? addButton : undefined} />
        {sites.length === 0 ? (
          <div className="surface rounded-lg border border-border bg-card">
            <EmptyState level={2} icon={Globe} title="No websites yet" description="Add your first website to start tracking its SEO, AEO and GEO." action={addButton} />
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {sites.map((site) => (
              <li key={site.id}>
                <Link
                  href={`/sites/${site.id}`}
                  className="surface group block rounded-lg border border-border bg-card p-6 transition-colors hover:border-ring/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-semibold group-hover:text-link">{site.name}</h2>
                      <p className="truncate text-sm text-muted-foreground">{site.domain}</p>
                    </div>
                    <Badge>{marketLabel(site.country)}</Badge>
                  </div>
                  <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-border pt-4">
                    {[
                      { label: "Keywords", value: site._count.keywords },
                      { label: "Competitors", value: site._count.competitors },
                      { label: "AI questions", value: site._count.aiPrompts },
                    ].map((stat) => (
                      <div key={stat.label} className="flex flex-col-reverse">
                        <dt className="text-xs text-muted-foreground">{stat.label}</dt>
                        <dd className="font-display text-xl font-semibold">{stat.value}</dd>
                      </div>
                    ))}
                  </dl>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
