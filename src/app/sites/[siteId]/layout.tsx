import type { JSX, ReactNode } from "react";
import { SiteNav } from "@/components/layout/SiteNav";
import { getSite } from "@/lib/sites";

export default async function SiteLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ siteId: string }>;
}): Promise<JSX.Element> {
  const { siteId } = await params;
  const site = await getSite(siteId);
  return (
    <div className="min-h-screen md:flex">
      <SiteNav siteId={site.id} siteName={site.name} domain={site.domain} />
      <main id="main" className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
