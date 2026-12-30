import "server-only";

import { prisma } from "@/lib/db";
import {
  DEFAULT_EPIBITS_CONFIG,
  hintCostForOrder,
  HINT_LABELS,
  type EpiBitsConfig,
} from "@/lib/gamification/epibits";

export async function getEpiBitsConfig(): Promise<EpiBitsConfig> {
  try {
    const row = await prisma.epiBitRewardConfig.findUnique({
      where: { id: "default" },
    });
    if (!row) return DEFAULT_EPIBITS_CONFIG;
    return {
      solveReward: row.solveReward,
      dailyChallengeBonus: row.dailyChallengeBonus,
      weeklyQuestBonus: row.weeklyQuestBonus,
      hint1Cost: row.hint1Cost,
      hint2Cost: row.hint2Cost,
      hint3Cost: row.hint3Cost,
    };
  } catch {
    return DEFAULT_EPIBITS_CONFIG;
  }
}

export async function getUserEpiBitsSummary(userId: string) {
  const [profile, transactions, earnedAgg, spentAgg] = await Promise.all([
    prisma.profile.findUnique({
      where: { userId },
      select: { epibitsBalance: true, timezone: true },
    }),
    prisma.epiBitTransaction.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        kind: true,
        amount: true,
        balanceAfter: true,
        reason: true,
        createdAt: true,
      },
    }),
    prisma.epiBitTransaction.aggregate({
      where: { userId, amount: { gt: 0 } },
      _sum: { amount: true },
    }),
    prisma.epiBitTransaction.aggregate({
      where: { userId, amount: { lt: 0 } },
      _sum: { amount: true },
    }),
  ]);

  return {
    balance: profile?.epibitsBalance ?? 0,
    timezone: profile?.timezone ?? "UTC",
    totalEarned: earnedAgg._sum.amount ?? 0,
    totalSpent: Math.abs(spentAgg._sum.amount ?? 0),
    transactions,
  };
}

/**
 * Idempotent, concurrency-safe EpiBits earning transaction.
 * Uses `sourceKey @unique` inside a DB transaction so duplicate submissions
 * or concurrent retries never award coins twice.
 */
export async function awardEpiBitsOnce(params: {
  userId: string;
  sourceKey: string;
  kind: "SOLVE" | "DAILY_BONUS" | "QUEST_BONUS" | "EVENT" | "ADMIN_ADJUST";
  amount: number;
  reason: string;
}): Promise<{ awarded: boolean; balance: number }> {
  if (params.amount <= 0) {
    const p = await prisma.profile.findUnique({
      where: { userId: params.userId },
      select: { epibitsBalance: true },
    });
    return { awarded: false, balance: p?.epibitsBalance ?? 0 };
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.epiBitTransaction.findUnique({
        where: { sourceKey: params.sourceKey },
        select: { balanceAfter: true },
      });
      if (existing) {
        return { awarded: false, balance: existing.balanceAfter };
      }

      const profile = await tx.profile.upsert({
        where: { userId: params.userId },
        create: { userId: params.userId, epibitsBalance: params.amount },
        update: { epibitsBalance: { increment: params.amount } },
        select: { epibitsBalance: true },
      });

      await tx.epiBitTransaction.create({
        data: {
          userId: params.userId,
          sourceKey: params.sourceKey,
          kind: params.kind,
          amount: params.amount,
          balanceAfter: profile.epibitsBalance,
          reason: params.reason,
        },
      });

      return { awarded: true, balance: profile.epibitsBalance };
    });
  } catch (err) {
    // Unique violation under concurrent race: already awarded.
    if (err && typeof err === "object" && "code" in err && err.code === "P2002") {
      const p = await prisma.profile.findUnique({
        where: { userId: params.userId },
        select: { epibitsBalance: true },
      });
      return { awarded: false, balance: p?.epibitsBalance ?? 0 };
    }
    throw err;
  }
}

export async function awardSolveEpiBits(
  userId: string,
  problemId: string,
  problemTitle: string
) {
  const config = await getEpiBitsConfig();
  return awardEpiBitsOnce({
    userId,
    sourceKey: `solve:${userId}:${problemId}`,
    kind: "SOLVE",
    amount: config.solveReward,
    reason: `Solved "${problemTitle}"`,
  });
}

export async function getProblemHintEconomyState(
  userId: string | undefined,
  problemId: string,
  hints: { order: number; body: string }[]
) {
  const config = await getEpiBitsConfig();
  const [profile, purchases] = userId
    ? await Promise.all([
        prisma.profile.findUnique({
          where: { userId },
          select: { epibitsBalance: true },
        }),
        prisma.userHintPurchase.findMany({
          where: { userId, problemId },
          select: { hintOrder: true },
        }),
      ])
    : [null, []];

  const ownedSet = new Set(purchases.map((p) => p.hintOrder));
  return {
    balance: profile?.epibitsBalance ?? 0,
    hints: hints.slice(0, 3).map((h, i) => {
      const level = i + 1;
      const purchased = ownedSet.has(level);
      const label =
        level === 1 || level === 2 || level === 3
          ? HINT_LABELS[level]
          : `Hint ${level}`;
      return {
        level,
        label,
        cost: hintCostForOrder(level, config),
        hasContent: Boolean(h.body.trim()),
        purchased,
        body: purchased ? h.body : null,
      };
    }),
  };
}

/**
 * Atomic EpiBits hint purchase:
 * - Never charges for empty/unpublished hints
 * - Reopening an already-purchased hint is ALWAYS free
 * - Enforces `epibitsBalance >= cost` inside the conditional UPDATE so
 *   concurrent requests can never produce a negative balance
 */
export async function purchaseOrOpenHint(params: {
  userId: string;
  problemId: string;
  problemTitle: string;
  hintLevel: number;
  hintBody: string;
}): Promise<
  | { ok: true; body: string; balance: number; alreadyOwned: boolean; cost: number }
  | { ok: false; error: string; balance?: number }
> {
  if (!params.hintBody.trim()) {
    return { ok: false, error: "This hint has not been published yet." };
  }

  const config = await getEpiBitsConfig();
  const cost = hintCostForOrder(params.hintLevel, config);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.userHintPurchase.findUnique({
      where: {
        userId_problemId_hintOrder: {
          userId: params.userId,
          problemId: params.problemId,
          hintOrder: params.hintLevel,
        },
      },
      select: { id: true },
    });

    if (existing) {
      const p = await tx.profile.findUnique({
        where: { userId: params.userId },
        select: { epibitsBalance: true },
      });
      return {
        ok: true as const,
        body: params.hintBody,
        balance: p?.epibitsBalance ?? 0,
        alreadyOwned: true,
        cost: 0,
      };
    }

    // Atomic conditional decrement — prevents negative balance under concurrency.
    const debited = await tx.profile.updateMany({
      where: { userId: params.userId, epibitsBalance: { gte: cost } },
      data: { epibitsBalance: { decrement: cost } },
    });

    if (debited.count !== 1) {
      const p = await tx.profile.findUnique({
        where: { userId: params.userId },
        select: { epibitsBalance: true },
      });
      return {
        ok: false as const,
        error: `Not enough EpiBits (${p?.epibitsBalance ?? 0} EB available, ${cost} EB needed). Solve a new problem to earn +${config.solveReward} EB.`,
        balance: p?.epibitsBalance ?? 0,
      };
    }

    const updated = await tx.profile.findUniqueOrThrow({
      where: { userId: params.userId },
      select: { epibitsBalance: true },
    });

    await tx.userHintPurchase.create({
      data: {
        userId: params.userId,
        problemId: params.problemId,
        hintOrder: params.hintLevel,
        costEb: cost,
      },
    });

    await tx.epiBitTransaction.create({
      data: {
        userId: params.userId,
        sourceKey: `hint:${params.userId}:${params.problemId}:${params.hintLevel}`,
        kind: "HINT_PURCHASE",
        amount: -cost,
        balanceAfter: updated.epibitsBalance,
        reason: `Unlocked Hint ${params.hintLevel} on "${params.problemTitle}"`,
      },
    });

    return {
      ok: true as const,
      body: params.hintBody,
      balance: updated.epibitsBalance,
      alreadyOwned: false,
      cost,
    };
  });
}

export async function adminUpdateEpiBitsConfig(input: Partial<EpiBitsConfig>) {
  return prisma.epiBitRewardConfig.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      solveReward: Math.max(0, input.solveReward ?? DEFAULT_EPIBITS_CONFIG.solveReward),
      dailyChallengeBonus: Math.max(
        0,
        input.dailyChallengeBonus ?? DEFAULT_EPIBITS_CONFIG.dailyChallengeBonus
      ),
      weeklyQuestBonus: Math.max(
        0,
        input.weeklyQuestBonus ?? DEFAULT_EPIBITS_CONFIG.weeklyQuestBonus
      ),
      hint1Cost: Math.max(0, input.hint1Cost ?? DEFAULT_EPIBITS_CONFIG.hint1Cost),
      hint2Cost: Math.max(0, input.hint2Cost ?? DEFAULT_EPIBITS_CONFIG.hint2Cost),
      hint3Cost: Math.max(0, input.hint3Cost ?? DEFAULT_EPIBITS_CONFIG.hint3Cost),
    },
    update: {
      ...(input.solveReward !== undefined
        ? { solveReward: Math.max(0, input.solveReward) }
        : {}),
      ...(input.dailyChallengeBonus !== undefined
        ? { dailyChallengeBonus: Math.max(0, input.dailyChallengeBonus) }
        : {}),
      ...(input.weeklyQuestBonus !== undefined
        ? { weeklyQuestBonus: Math.max(0, input.weeklyQuestBonus) }
        : {}),
      ...(input.hint1Cost !== undefined
        ? { hint1Cost: Math.max(0, input.hint1Cost) }
        : {}),
      ...(input.hint2Cost !== undefined
        ? { hint2Cost: Math.max(0, input.hint2Cost) }
        : {}),
      ...(input.hint3Cost !== undefined
        ? { hint3Cost: Math.max(0, input.hint3Cost) }
        : {}),
    },
  });
}
