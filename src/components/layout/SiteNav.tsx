"use client";

import {
  ChartLine,
  FileText,
  Globe,
  LayoutDashboard,
  LogOut,
  Plug,
  ScanSearch,
  Search,
  Settings,
  Sparkles,
  Swords,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type JSX } from "react";
import { logout } from "@/actions/auth";
import { BrandMark } from "@/components/layout/Brand";
import { APP_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";

const SECTIONS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "", label: "Overview", icon: LayoutDashboard },
  { href: "/performance", label: "Performance", icon: ChartLine },
  { href: "/keywords", label: "Keywords", icon: Search },
  { href: "/competitors", label: "Competitors", icon: Swords },
  { href: "/audit", label: "Site audit", icon: ScanSearch },
  { href: "/content", label: "Content", icon: FileText },
  { href: "/ai-visibility", label: "AI visibility", icon: Sparkles },
  { href: "/settings", label: "Settings", icon: Settings },
];

const itemClass =
  "relative flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** The aurora bar that marks the current section: on the left edge in the sidebar, underneath on phones. */
function ActiveBar({ edge }: Readonly<{ edge: "left" | "bottom" }>): JSX.Element {
  return (
    <span
      aria-hidden
      className={cn(
        "absolute rounded-full from-aurora-1 to-aurora-2",
        edge === "left" ? "inset-y-2 left-0 w-0.5 bg-gradient-to-b" : "inset-x-3 bottom-0 h-0.5 bg-gradient-to-r",
      )}
    />
  );
}

export function SiteNav({ siteId, siteName, domain }: Readonly<{ siteId: string; siteName: string; domain: string }>): JSX.Element {
  const pathname = usePathname();
  const base = `/sites/${siteId}`;
  const isActive = (href: string): boolean => (href === "" ? pathname === base : pathname.startsWith(`${base}${href}`));
  const initial = (siteName.trim()[0] ?? domain[0] ?? "?").toUpperCase();
  const tabsRef = useRef<HTMLElement>(null);

  // On phones the tab strip scrolls sideways: bring the current section into view so it is never hidden off-screen.
  useEffect(() => {
    const nav = tabsRef.current;
    const current = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && current) nav.scrollLeft = current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2;
  }, [pathname]);

  return (
    <>
      {/* Desktop: sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:border-r md:border-border md:bg-sidebar/80 md:backdrop-blur-xl">
        <div className="px-3 pt-4">
          <Link
            href="/sites"
            className="flex min-h-9 items-center gap-2 rounded-md px-2 font-display text-sm font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandMark id="brand-sidebar" />
            {APP_NAME}
          </Link>
          <div className="mt-4 flex items-center gap-3 rounded-md border border-border bg-field/70 p-2">
            <span
              aria-hidden
              className="grid size-8 shrink-0 place-items-center rounded-sm bg-gradient-to-br from-aurora-1/35 to-aurora-2/20 font-display text-sm font-semibold ring-1 ring-inset ring-white/10"
            >
              {initial}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium" title={siteName}>
                {siteName}
              </p>
              <p className="truncate text-xs text-muted-foreground" title={domain}>
                {domain}
              </p>
            </div>
          </div>
        </div>
        <nav aria-label="Site sections" className="flex-1 space-y-1 overflow-y-auto p-3">
          {SECTIONS.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={label}
                href={`${base}${href}`}
                aria-current={active ? "page" : undefined}
                className={cn(itemClass, active && "bg-accent font-medium text-accent-foreground")}
              >
                {active ? <ActiveBar edge="left" /> : null}
                <Icon aria-hidden className={cn("size-4 shrink-0", active && "text-link")} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="space-y-1 border-t border-border p-3">
          <Link href="/sites" className={itemClass}>
            <Globe aria-hidden className="size-4 shrink-0" />
            <span>All websites</span>
          </Link>
          <Link href="/setup" className={cn(itemClass, pathname === "/setup" && "bg-accent text-accent-foreground")}>
            <Plug aria-hidden className="size-4 shrink-0" />
            <span>Setup</span>
          </Link>
          <form action={logout}>
            <button type="submit" className={cn(itemClass, "w-full")}>
              <LogOut aria-hidden className="size-4 shrink-0" />
              <span>Log out</span>
            </button>
          </form>
        </div>
      </aside>

      {/* Mobile: top bar + horizontally scrolling tabs */}
      <div className="sticky top-0 z-20 border-b border-border/70 bg-background/80 backdrop-blur-xl md:hidden">
        <div className="flex h-14 items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark id="brand-mobile" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{siteName}</p>
              <p className="truncate text-xs text-muted-foreground">{domain}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center">
            <Link href="/sites" aria-label="All websites" className="inline-flex size-11 items-center justify-center rounded-md transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
              <Globe aria-hidden className="size-4" />
            </Link>
            <Link href="/setup" aria-label="Setup" className="inline-flex size-11 items-center justify-center rounded-md transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
              <Plug aria-hidden className="size-4" />
            </Link>
          </div>
        </div>
        <nav
          ref={tabsRef}
          aria-label="Site sections"
          className="flex gap-1 overflow-x-auto px-2 pb-2 [mask-image:linear-gradient(to_right,transparent,black_12px,black_calc(100%-32px),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {SECTIONS.map(({ href, label }) => {
            const active = isActive(href);
            return (
              <Link
                key={label}
                href={`${base}${href}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative inline-flex min-h-11 shrink-0 items-center rounded-md px-3 text-sm text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  active && "bg-accent font-medium text-accent-foreground",
                )}
              >
                {active ? <ActiveBar edge="bottom" /> : null}
                {label}
              </Link>
            );
          })}
        </nav>
      </div>
    </>
  );
}
