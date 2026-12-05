import type { JSX, ReactNode } from "react";
import { Aurora } from "@/components/layout/Brand";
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
      {/* relative + isolate: the aurora glows behind this column's content, never over the sidebar */}
      <main id="main" className="relative isolate min-w-0 flex-1 px-4 py-6 md:px-8 md:py-10">
        <Aurora />
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
