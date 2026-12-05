import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { Mona_Sans } from "next/font/google";
import { connection } from "next/server";
import type { JSX, ReactNode } from "react";
import { Toaster } from "sonner";
import { APP_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: { template: `%s · ${APP_NAME}`, default: APP_NAME },
  description:
    "Private SEO, AEO and GEO workspace: keyword research, rankings, site audits, AI rewrites and AI-assistant visibility for your own websites.",
  // A private, password-protected tool: keep it out of every index.
  robots: { index: false, follow: false, nocache: true },
};

export const viewport: Viewport = {
  themeColor: "#070a13",
  colorScheme: "dark",
};

// Display face for page titles, big numbers and the wordmark. Downloaded at build time and served by the app,
// so browsers never contact Google. The width axis lets headings run wide while body text stays Geist.
const monaSans = Mona_Sans({ subsets: ["latin"], axes: ["wdth"], variable: "--font-display", display: "swap" });

export default async function RootLayout({ children }: { children: ReactNode }): Promise<JSX.Element> {
  // Every page is per-request (database + login), so never prerender at build time.
  await connection();
  return (
    <html lang="en" className={cn("dark", GeistSans.variable, GeistMono.variable, monaSans.variable)}>
      <body className="min-h-screen font-sans">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:ring-2 focus:ring-ring"
        >
          Skip to content
        </a>
        {children}
        <Toaster theme="dark" position="bottom-right" richColors closeButton />
      </body>
    </html>
  );
}
