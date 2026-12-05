"use client";

import { useEffect, type JSX } from "react";
import { Callout } from "@/components/shared/Callout";
import { Button } from "@/components/ui/button";

export default function SiteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }): JSX.Element {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Callout
      tone="danger"
      title="This page couldn't load"
      action={
        <Button type="button" variant="outline" size="sm" onClick={reset}>
          Try again
        </Button>
      }
    >
      {error.message.startsWith("Invalid .env")
        ? error.message
        : "Something went wrong while loading this page. Check the server terminal for details."}
    </Callout>
  );
}
