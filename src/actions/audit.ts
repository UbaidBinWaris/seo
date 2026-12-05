"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, toErrorMessage, type ActionResult } from "@/lib/result";
import { startAudit } from "@/lib/tasks/audit";

export async function runAudit(siteId: string): Promise<ActionResult<{ jobId: string }>> {
  try {
    const jobId = await startAudit(siteId);
    revalidatePath(`/sites/${siteId}/audit`);
    return ok({ jobId });
  } catch (err) {
    return fail(toErrorMessage(err, "runAudit"));
  }
}
