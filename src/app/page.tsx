import { redirect } from "next/navigation";
import { db } from "@/lib/db";

export default async function HomePage(): Promise<never> {
  const site = await db.site.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } });
  redirect(site ? `/sites/${site.id}` : "/sites/new");
}
