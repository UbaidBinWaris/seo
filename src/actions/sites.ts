"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { fail, ok, toErrorMessage, type ActionResult } from "@/lib/result";
import { normalizeDomain, splitList } from "@/lib/utils";
import { DomainSchema, IdSchema, SiteFormSchema, type SiteFormValues } from "@/lib/validations";

function toSiteData(values: SiteFormValues) {
  return {
    name: values.name,
    domain: normalizeDomain(values.domain),
    brandName: values.brandName,
    brandAliases: splitList(values.brandAliases),
    description: values.description || null,
    country: values.country,
    languageCode: values.languageCode,
    gscProperty: values.gscProperty || null,
    ga4PropertyId: values.ga4PropertyId || null,
  };
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

export async function createSite(values: SiteFormValues): Promise<ActionResult<{ siteId: string }>> {
  const parsed = SiteFormSchema.safeParse(values);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the form and try again.");
  try {
    const site = await db.site.create({ data: toSiteData(parsed.data), select: { id: true } });
    revalidatePath("/sites");
    return ok({ siteId: site.id });
  } catch (err) {
    if (isUniqueViolation(err)) return fail("You've already added this website.");
    return fail(toErrorMessage(err, "createSite"));
  }
}

export async function updateSite(siteId: string, values: SiteFormValues): Promise<ActionResult<null>> {
  const parsed = SiteFormSchema.safeParse(values);
  if (!parsed.success || !IdSchema.safeParse(siteId).success) {
    return fail(parsed.error?.issues[0]?.message ?? "Check the form and try again.");
  }
  try {
    await db.site.update({ where: { id: siteId }, data: toSiteData(parsed.data) });
    revalidatePath(`/sites/${siteId}`, "layout");
    return ok(null);
  } catch (err) {
    if (isUniqueViolation(err)) return fail("Another site already uses this domain.");
    return fail(toErrorMessage(err, "updateSite"));
  }
}

export async function deleteSite(siteId: string): Promise<ActionResult<null>> {
  if (!IdSchema.safeParse(siteId).success) return fail("Site not found.");
  try {
    await db.site.delete({ where: { id: siteId } });
    revalidatePath("/sites");
    return ok(null);
  } catch (err) {
    return fail(toErrorMessage(err, "deleteSite"));
  }
}

export async function addCompetitor(siteId: string, domainInput: string): Promise<ActionResult<null>> {
  const parsed = DomainSchema.safeParse(domainInput);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Enter a valid domain.");
  try {
    const site = await db.site.findUnique({ where: { id: siteId }, select: { domain: true } });
    if (!site) return fail("Site not found.");
    const domain = normalizeDomain(parsed.data);
    if (domain === site.domain) return fail("That's your own website.");
    await db.competitor.create({ data: { siteId, domain } });
    revalidatePath(`/sites/${siteId}`, "layout");
    return ok(null);
  } catch (err) {
    if (isUniqueViolation(err)) return fail("That competitor is already on your list.");
    return fail(toErrorMessage(err, "addCompetitor"));
  }
}

export async function removeCompetitor(siteId: string, competitorId: string): Promise<ActionResult<null>> {
  try {
    await db.competitor.deleteMany({ where: { id: competitorId, siteId } });
    revalidatePath(`/sites/${siteId}`, "layout");
    return ok(null);
  } catch (err) {
    return fail(toErrorMessage(err, "removeCompetitor"));
  }
}
