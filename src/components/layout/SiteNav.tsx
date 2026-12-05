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
import type { JSX } from "react";
import { logout } from "@/actions/auth";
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
  "flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function SiteNav({ siteId, siteName, domain }: { siteId: string; siteName: string; domain: string }): JSX.Element {
  const pathname = usePathname();
  const base = `/sites/${siteId}`;
  const isActive = (href: string): boolean => (href === "" ? pathname === base : pathname.startsWith(`${base}${href}`));

  return (
    <>
      {/* Desktop: sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:border-r md:border-border md:bg-card/40">
        <div className="border-b border-border px-4 py-5">
          <Link href="/sites" className="text-sm font-semibold tracking-tight hover:text-link">
            {APP_NAME}
          </Link>
          <p className="mt-4 truncate text-sm font-medium" title={siteName}>
            {siteName}
          </p>
          <p className="truncate text-xs text-muted-foreground" title={domain}>
            {domain}
          </p>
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
                <Icon aria-hidden className="size-4 shrink-0" />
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
      <div className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur md:hidden">
        <div className="flex h-14 items-center justify-between gap-2 px-4">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{siteName}</p>
            <p className="truncate text-xs text-muted-foreground">{domain}</p>
          </div>
          <div className="flex shrink-0 items-center">
            <Link href="/sites" aria-label="All websites" className="inline-flex size-11 items-center justify-center rounded-md hover:bg-accent">
              <Globe aria-hidden className="size-4" />
            </Link>
            <Link href="/setup" aria-label="Setup" className="inline-flex size-11 items-center justify-center rounded-md hover:bg-accent">
              <Plug aria-hidden className="size-4" />
            </Link>
          </div>
        </div>
        <nav aria-label="Site sections" className="flex gap-1 overflow-x-auto px-2 pb-2">
          {SECTIONS.map(({ href, label }) => {
            const active = isActive(href);
            return (
              <Link
                key={label}
                href={`${base}${href}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center rounded-md px-3 text-sm text-muted-foreground",
                  active && "bg-accent font-medium text-accent-foreground",
                )}
              >
                {label}
              </Link>
            );
          })}
        </nav>
      </div>
    </>
  );
}
