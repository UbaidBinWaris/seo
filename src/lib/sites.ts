import "server-only";
import type { Site } from "@prisma/client";
import { notFound } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";

/** One query per request even when both the layout and the page ask for the site. */
export const getSite = cache(async (siteId: string): Promise<Site> => {
  const site = await db.site.findUnique({ where: { id: siteId } });
  if (!site) notFound();
  return site;
});
