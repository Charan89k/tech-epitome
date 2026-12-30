import "server-only";

import { prisma } from "@/lib/db";
import {
  computeDeveloperRank,
  computeLevelFromXp,
  questPeriodKey,
  RARITIES,
  type Rarity,
} from "@/lib/gamification/engine";
import {
  listAchievements,
  readAchievementCounters,
  type AchievementProgress,
} from "@/services/achievements";

export const PROBLEM_XP = {
  EASY: 10,
  MEDIUM: 20,
  HARD: 35,
} as const;

export type QuestState = {
  slug: string;
  title: string;
  description: string;
  cadence: "DAILY" | "WEEKLY" | "MONTHLY";
  periodKey: string;
  current: number;
  target: number;
  xpReward: number;
  completed: boolean;
};

export async function getUserQuests(userId: string, now = new Date()): Promise<QuestState[]> {
  const templates = await prisma.questTemplate.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }],
  });
  if (templates.length === 0) return [];

  const dayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  const weekStart = new Date(dayStart.getTime() - 6 * 86_400_000);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  const [
    dailySolved,
    weeklySolved,
    monthlySolved,
    dailyDays,
    weeklyDays,
    weeklyChapters,
    monthlyContests,
    completions,
  ] = await Promise.all([
    prisma.userProblemProgress.count({
      where: { userId, status: "SOLVED", firstSolvedAt: { gte: dayStart } },
    }),
    prisma.userProblemProgress.count({
      where: { userId, status: "SOLVED", firstSolvedAt: { gte: weekStart } },
    }),
    prisma.userProblemProgress.count({
      where: { userId, status: "SOLVED", firstSolvedAt: { gte: monthStart } },
    }),
    prisma.studyDay.count({ where: { userId, day: { gte: dayStart } } }),
    prisma.studyDay.count({ where: { userId, day: { gte: weekStart } } }),
    prisma.userChapterProgress.count({
      where: { userId, status: "COMPLETED", completedAt: { gte: weekStart } },
    }),
    prisma.contestEntry.count({
      where: { userId, joinedAt: { gte: monthStart } },
    }),
    prisma.userQuestCompletion.findMany({
      where: { userId },
      select: { questSlug: true, periodKey: true },
    }),
  ]);

  const doneSet = new Set(completions.map((c) => `${c.questSlug}:${c.periodKey}`));
  const results: QuestState[] = [];

  for (const q of templates) {
    const cadence =
      q.cadence === "MONTHLY"
        ? "MONTHLY"
        : q.cadence === "WEEKLY"
          ? "WEEKLY"
          : "DAILY";
    const periodKey = questPeriodKey(cadence, now);
    let current = 0;
    if (q.metric === "PROBLEMS_SOLVED") {
      current =
        cadence === "DAILY"
          ? dailySolved
          : cadence === "WEEKLY"
            ? weeklySolved
            : monthlySolved;
    } else if (q.metric === "STUDY_DAYS") {
      current = cadence === "DAILY" ? dailyDays : weeklyDays;
    } else if (q.metric === "CHAPTERS_DONE") {
      current = weeklyChapters;
    } else if (q.metric === "CONTESTS") {
      current = monthlyContests;
    }

    const completed = doneSet.has(`${q.slug}:${periodKey}`) || current >= q.target;

    // Persist newly completed quest XP idempotently.
    if (completed && !doneSet.has(`${q.slug}:${periodKey}`)) {
      await prisma.userQuestCompletion
        .create({
          data: {
            userId,
            questSlug: q.slug,
            periodKey,
            xpAwarded: q.xpReward,
          },
        })
        .catch(() => {});
      await prisma.xpLedger
        .create({
          data: {
            userId,
            sourceKey: `quest:${userId}:${q.slug}:${periodKey}`,
            kind: "QUEST",
            amount: q.xpReward,
            label: `Quest completed: ${q.title}`,
          },
        })
        .catch(() => {});
    }

    results.push({
      slug: q.slug,
      title: q.title,
      description: q.description,
      cadence,
      periodKey,
      current: Math.min(current, q.target),
      target: q.target,
      xpReward: q.xpReward,
      completed,
    });
  }

  return results;
}

export async function getGamificationOverview(userId: string) {
  const [achievements, counters, ledgerEntries, ledgerQuestBonus] =
    await Promise.all([
      listAchievements(userId),
      readAchievementCounters(userId),
      prisma.xpLedger.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 15,
        select: { id: true, kind: true, amount: true, label: true, createdAt: true },
      }),
      prisma.xpLedger.aggregate({
        where: { userId, kind: { in: ["QUEST", "DAILY", "CONTEST", "BONUS"] } },
        _sum: { amount: true },
      }),
    ]);

  const unlocked = achievements.filter((a) => a.unlockedAt !== null);
  const problemXp =
    counters.easySolved * PROBLEM_XP.EASY +
    counters.mediumSolved * PROBLEM_XP.MEDIUM +
    counters.hardSolved * PROBLEM_XP.HARD;
  const achievementXp = unlocked.reduce((sum, a) => sum + a.xp, 0);
  const bonusXp = ledgerQuestBonus._sum.amount ?? 0;
  const totalXp = problemXp + achievementXp + bonusXp;

  const level = computeLevelFromXp(totalXp);
  const rank = computeDeveloperRank({
    problemsSolved: counters.problemsSolved,
    mediumSolved: counters.mediumSolved,
    hardSolved: counters.hardSolved,
    patternsMastered: counters.patternsMastered,
    coursesCompleted: counters.coursesCompleted,
    longestStreak: counters.longestStreak,
  });

  const rarityDistribution = Object.fromEntries(
    RARITIES.map((r) => [r, 0])
  ) as Record<Rarity, number>;
  for (const a of unlocked) {
    rarityDistribution[a.rarity] += 1;
  }

  const featured: AchievementProgress[] = unlocked.filter((a) => a.featured);
  const completionPercent =
    achievements.length > 0
      ? Math.round((unlocked.length / achievements.length) * 100)
      : 0;

  return {
    level,
    rank,
    totalXp,
    xpBreakdown: { problemXp, achievementXp, bonusXp },
    counters,
    achievements,
    unlockedCount: unlocked.length,
    totalAchievements: achievements.length,
    completionPercent,
    rarityDistribution,
    featured,
    recentFeed: ledgerEntries,
  };
}
