import Link from "next/link";
import type { JSX } from "react";
import { logout } from "@/actions/auth";
import { APP_NAME } from "@/lib/constants";

/** Top bar for pages outside a site (site list, setup). */
export function AppHeader(): JSX.Element {
  const linkClass =
    "inline-flex min-h-11 items-center rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground md:min-h-9";
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 md:px-8">
        <Link href="/sites" className="text-sm font-semibold tracking-tight hover:text-link">
          {APP_NAME}
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1">
          <Link href="/sites" className={linkClass}>
            Websites
          </Link>
          <Link href="/setup" className={linkClass}>
            Setup
          </Link>
          <form action={logout}>
            <button type="submit" className={linkClass}>
              Log out
            </button>
          </form>
        </nav>
      </div>
    </header>
  );
}
