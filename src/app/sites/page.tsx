import { Globe, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { JSX } from "react";
import { AppHeader } from "@/components/layout/AppHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageHeader } from "@/components/shared/PageHeader";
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
      <AppHeader />
      <main id="main" className="mx-auto max-w-6xl px-4 py-8 md:px-8">
        <PageHeader title="Websites" description="Each website has its own keywords, competitors, audits and AI checks." actions={sites.length > 0 ? addButton : undefined} />
        {sites.length === 0 ? (
          <div className="rounded-lg border border-border bg-card">
            <EmptyState icon={Globe} title="No websites yet" description="Add your first website to start tracking its SEO, AEO and GEO." action={addButton} />
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {sites.map((site) => (
              <li key={site.id}>
                <Link
                  href={`/sites/${site.id}`}
                  className="block rounded-lg border border-border bg-card p-6 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <h2 className="truncate text-base font-semibold">{site.name}</h2>
                  <p className="truncate text-sm text-muted-foreground">{site.domain}</p>
                  <p className="mt-4 text-xs text-muted-foreground">
                    {marketLabel(site.country)} · {site._count.keywords} keywords · {site._count.competitors} competitors ·{" "}
                    {site._count.aiPrompts} AI questions
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
