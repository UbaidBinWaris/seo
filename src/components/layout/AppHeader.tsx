import Link from "next/link";
import type { JSX } from "react";
import { logout } from "@/actions/auth";
import { Aurora, BrandMark } from "@/components/layout/Brand";
import { APP_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { key: "sites", href: "/sites", label: "Websites" },
  { key: "setup", href: "/setup", label: "Setup" },
] as const;

/**
 * Top bar for pages outside a site (site list, setup, add website). It also renders the page glow: positioned
 * against the page itself, the glow sits behind every page's content without each page needing a wrapper.
 */
export function AppHeader({ current }: Readonly<{ current?: (typeof NAV_LINKS)[number]["key"] }>): JSX.Element {
  const linkClass =
    "relative inline-flex min-h-11 items-center rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-9";
  return (
    <>
      <Aurora />
      <header className="sticky top-0 z-20 border-b border-border/70 bg-background/70 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 md:px-8">
          <Link
            href="/sites"
            className="flex min-h-11 items-center gap-2 rounded-md font-display text-sm font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-9"
          >
            <BrandMark id="brand-header" />
            {APP_NAME}
          </Link>
          <nav aria-label="Main" className="flex items-center gap-1">
            {NAV_LINKS.map((link) => {
              const active = link.key === current;
              return (
                <Link
                  key={link.key}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(linkClass, active && "bg-accent font-medium text-accent-foreground")}
                >
                  {active ? (
                    <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-gradient-to-r from-aurora-1 to-aurora-2" />
                  ) : null}
                  {link.label}
                </Link>
              );
            })}
            <form action={logout}>
              <button type="submit" className={linkClass}>
                Log out
              </button>
            </form>
          </nav>
        </div>
      </header>
    </>
  );
}
