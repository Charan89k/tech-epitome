import "server-only";

import { z } from "zod";

import { prisma } from "@/lib/db";
import {
  daysBetweenDateKeys,
  localDateKey,
  sortDailyStreakers,
  type StreakerRow,
} from "@/lib/gamification/epibits";

/** Only learners who opted in, and who chose a public name. */
export async function getLeaderboard(limit = 100) {
  return prisma.profile.findMany({
    where: {
      publicProfile: true,
      username: { not: null },
      problemsSolved: { gt: 0 },
      user: { status: "ACTIVE" },
    },
    orderBy: [
      { problemsSolved: "desc" },
      { hardSolved: "desc" },
      { longestStreak: "desc" },
    ],
    take: limit,
    select: {
      username: true,
      problemsSolved: true,
      easySolved: true,
      mediumSolved: true,
      hardSolved: true,
      currentStreak: true,
    },
  });
}

export type StreakerScope = "daily" | "weekly" | "monthly" | "all-time";

/**
 * Real Daily/Weekly/Monthly/All-Time Streakers leaderboard.
 * Only includes active, opted-in public profiles. Zero mock rankings.
 */
export async function getDailyStreakersLeaderboard(
  scope: StreakerScope = "daily",
  limit = 50,
  now = new Date()
): Promise<StreakerRow[]> {
  const windowDays = scope === "weekly" ? 7 : scope === "monthly" ? 30 : 7;
  const since = new Date(now.getTime() - windowDays * 86_400_000);

  const profiles = await prisma.profile.findMany({
    where: {
      publicProfile: true,
      username: { not: null },
      user: { status: "ACTIVE" },
      OR: [{ currentStreak: { gt: 0 } }, { longestStreak: { gt: 0 } }, { problemsSolved: { gt: 0 } }],
    },
    take: Math.max(limit * 2, 100),
    select: {
      userId: true,
      username: true,
      currentStreak: true,
      longestStreak: true,
      lastActiveOn: true,
      timezone: true,
      problemsSolved: true,
      totalXp: true,
    },
  });

  if (profiles.length === 0) return [];

  const userIds = profiles.map((p) => p.userId);
  const recentDays = await prisma.studyDay.findMany({
    where: { userId: { in: userIds }, day: { gte: since } },
    select: { userId: true, day: true, solved: true },
  });

  const activeCountMap = new Map<string, number>();
  const todaySolvedMap = new Map<string, number>();
  const todayUtcKey = localDateKey(now, "UTC");

  for (const row of recentDays) {
    activeCountMap.set(row.userId, (activeCountMap.get(row.userId) ?? 0) + 1);
    if (localDateKey(row.day, "UTC") === todayUtcKey) {
      todaySolvedMap.set(row.userId, (todaySolvedMap.get(row.userId) ?? 0) + row.solved);
    }
  }

  const rows: StreakerRow[] = profiles.map((p) => {
    const todayKey = localDateKey(now, p.timezone);
    const lastKey = p.lastActiveOn ? localDateKey(p.lastActiveOn, p.timezone) : null;
    const gap = lastKey ? daysBetweenDateKeys(lastKey, todayKey) : 999;
    const activeStreak = gap <= 1 && p.currentStreak > 0;
    return {
      username: p.username!,
      currentStreak: activeStreak ? p.currentStreak : 0,
      activeStreak,
      longestStreak: p.longestStreak,
      activeDaysRecent: activeCountMap.get(p.userId) ?? 0,
      solvedToday: todaySolvedMap.get(p.userId) ?? 0,
      problemsSolved: p.problemsSolved,
      totalXp: p.totalXp,
    };
  });

  if (scope === "all-time") {
    return rows
      .sort(
        (a, b) =>
          b.longestStreak - a.longestStreak ||
          b.problemsSolved - a.problemsSolved ||
          a.username.localeCompare(b.username)
      )
      .slice(0, limit);
  }

  return sortDailyStreakers(rows).slice(0, limit);
}

/** Null unless that learner opted in, so a private name looks like a missing one. */
export async function getPublicProfile(username: string) {
  const profile = await prisma.profile.findFirst({
    where: { username, publicProfile: true, user: { status: "ACTIVE" } },
    select: {
      username: true,
      bio: true,
      problemsSolved: true,
      easySolved: true,
      mediumSolved: true,
      hardSolved: true,
      currentStreak: true,
      longestStreak: true,
      userId: true,
    },
  });
  if (!profile) return null;
  const achievements = await prisma.userAchievement.findMany({
    where: {
      userId: profile.userId,
      achievement: { isCampusOnly: false },
    },
    select: { achievement: { select: { name: true, description: true } } },
    take: 24,
  });
  const { userId: _userId, ...rest } = profile;
  return { ...rest, achievements: achievements.map((a) => a.achievement) };
}

export const publicProfileSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9](?:[a-z0-9_-]{1,28}[a-z0-9])$/, {
      message: "3-30 lowercase letters, digits, hyphens or underscores.",
    }),
  publicProfile: z.boolean(),
});

export type PublicProfileResult = "saved" | "username_taken";

export async function savePublicProfile(
  userId: string,
  input: z.infer<typeof publicProfileSchema>
): Promise<PublicProfileResult> {
  const clash = await prisma.profile.findUnique({
    where: { username: input.username },
    select: { userId: true },
  });
  if (clash && clash.userId !== userId) return "username_taken";
  await prisma.profile.upsert({
    where: { userId },
    create: { userId, ...input },
    update: input,
  });
  return "saved";
}
