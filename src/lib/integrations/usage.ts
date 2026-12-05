import "server-only";
import { db } from "@/lib/db";

type UsageEntry = {
  provider: "openai";
  operation: string;
  costUsd?: number;
  inputTokens?: number;
  outputTokens?: number;
};

/** Best-effort usage log. A failed write must never fail the user's action, so it only logs. */
export async function recordUsage(entry: UsageEntry): Promise<void> {
  try {
    await db.apiUsage.create({
      data: {
        provider: entry.provider,
        operation: entry.operation,
        costUsd: entry.costUsd ?? 0,
        inputTokens: entry.inputTokens,
        outputTokens: entry.outputTokens,
      },
    });
  } catch (err) {
    console.error("[usage] failed to record API usage", err);
  }
}

export type MonthlyUsage = {
  openaiInputTokens: number;
  openaiOutputTokens: number;
  openaiCalls: number;
};

export async function usageThisMonth(): Promise<MonthlyUsage> {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const openai = await db.apiUsage.aggregate({
    where: { provider: "openai", createdAt: { gte: monthStart } },
    _sum: { inputTokens: true, outputTokens: true },
    _count: { _all: true },
  });
  return {
    openaiInputTokens: openai._sum.inputTokens ?? 0,
    openaiOutputTokens: openai._sum.outputTokens ?? 0,
    openaiCalls: openai._count._all,
  };
}
