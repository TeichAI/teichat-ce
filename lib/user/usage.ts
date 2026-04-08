import { prisma } from "@/lib/db";

export const DEFAULT_WEEKLY_TOKEN_LIMIT = 1_000_000;
const LIMIT_WINDOW_DAYS = 7;

function getUsageWindowStart() {
  const windowStart = new Date();
  windowStart.setDate(windowStart.getDate() - LIMIT_WINDOW_DAYS);
  return windowStart;
}

export async function getUsage(userId: string) {
  const windowStart = getUsageWindowStart();
  const tokenLimit = DEFAULT_WEEKLY_TOKEN_LIMIT;

  const [totalUsage, usageByModel, oldestLog] = await Promise.all([
    prisma.tokenUsageLog.aggregate({
      where: {
        userId,
        createdAt: {
          gte: windowStart,
        },
      },
      _sum: {
        totalTokens: true,
      },
    }),
    prisma.tokenUsageLog.groupBy({
      by: ["model"],
      where: {
        userId,
        createdAt: {
          gte: windowStart,
        },
      },
      _sum: {
        totalTokens: true,
      },
    }),
    prisma.tokenUsageLog.findFirst({
      where: {
        userId,
        createdAt: {
          gte: windowStart,
        },
      },
      orderBy: {
        createdAt: "asc",
      },
      select: {
        createdAt: true,
      },
    }),
  ]);

  const typedUsageByModel = usageByModel as Array<{
    model: string;
    _sum: { totalTokens: number | null };
  }>;

  const modelUsage = Object.fromEntries(
    typedUsageByModel.map((entry) => [entry.model, entry._sum.totalTokens || 0])
  );
  const totalTokens = totalUsage._sum.totalTokens || 0;

  let resetDate: Date | null = null;
  if (oldestLog) {
    resetDate = new Date(oldestLog.createdAt);
    resetDate.setDate(resetDate.getDate() + LIMIT_WINDOW_DAYS);
  }

  return {
    total: totalTokens,
    limit: tokenLimit,
    remaining: Math.max(0, tokenLimit - totalTokens),
    modelUsage,
    resetDate,
  };
}

export async function checkLimit(userId: string) {
  const windowStart = getUsageWindowStart();
  const usage = await prisma.tokenUsageLog.aggregate({
    where: {
      userId,
      createdAt: {
        gte: windowStart,
      },
    },
    _sum: {
      totalTokens: true,
    },
  });

  return (usage._sum.totalTokens || 0) < DEFAULT_WEEKLY_TOKEN_LIMIT;
}

interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export async function logUsage(userId: string, model: string, usage: TokenUsage) {
  if (usage.totalTokens <= 0) {
    return;
  }

  await prisma.tokenUsageLog.create({
    data: {
      userId,
      model,
      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      totalTokens: usage.totalTokens,
    },
  });
}
