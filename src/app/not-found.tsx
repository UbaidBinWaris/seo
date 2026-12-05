import Link from "next/link";
import type { JSX } from "react";
import { Aurora, BrandMark } from "@/components/layout/Brand";
import { Button } from "@/components/ui/button";

export default function NotFound(): JSX.Element {
  return (
    <main id="main" className="relative isolate flex min-h-screen flex-col items-center justify-center gap-4 overflow-hidden px-4 text-center">
      <Aurora full />
      <BrandMark id="brand-404" className="size-10" />
      <h1 className="font-display text-3xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-sm text-muted-foreground">That website or page doesn&apos;t exist here.</p>
      <Button asChild className="mt-2">
        <Link href="/sites">Go to your websites</Link>
      </Button>
    </main>
  );
}
