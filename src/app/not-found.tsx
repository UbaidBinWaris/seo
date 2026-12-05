import Link from "next/link";
import type { JSX } from "react";
import { Button } from "@/components/ui/button";

export default function NotFound(): JSX.Element {
  return (
    <main id="main" className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-sm text-muted-foreground">That website or page doesn&apos;t exist here.</p>
      <Button asChild>
        <Link href="/sites">Go to your websites</Link>
      </Button>
    </main>
  );
}
