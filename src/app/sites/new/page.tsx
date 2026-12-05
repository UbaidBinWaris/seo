import type { Metadata } from "next";
import type { JSX } from "react";
import { SiteForm } from "@/components/features/sites/SiteForm";
import { AppHeader } from "@/components/layout/AppHeader";
import { PageHeader } from "@/components/shared/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { googleConnection, listSearchConsoleProperties } from "@/lib/integrations/google";
import { settle } from "@/lib/result";

export const metadata: Metadata = { title: "Add website" };

export default async function NewSitePage(): Promise<JSX.Element> {
  const google = googleConnection();
  const properties = google.connected ? await settle(listSearchConsoleProperties(), "new-site:gsc") : null;

  return (
    <>
      <AppHeader current="sites" />
      <main id="main" className="mx-auto max-w-3xl px-4 py-8 md:px-8">
        <PageHeader title="Add a website" description="You can change any of this later in Settings. Only the address and brand name are required." />
        <Card>
          <CardContent className="pt-6">
            <SiteForm
              gscProperties={properties?.ok ? properties.value.map((p) => p.siteUrl) : []}
              serviceAccountEmail={google.email}
            />
          </CardContent>
        </Card>
      </main>
    </>
  );
}
