import "server-only";

import { randomBytes } from "node:crypto";

import type { AchievementKind } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import {
  normalizeCategory,
  normalizeRarity,
  type AchievementCategory,
  type Rarity,
} from "@/lib/gamification/engine";
import { notifyQuietly } from "@/services/notifications";
import { PATTERN_MASTERY_THRESHOLD } from "@/services/progress";

/**
 * Achievements.
 *
 * Every counter is recomputed from authoritative rows, not incremented —
 * making awarding idempotent and immune to drift. Campus-only achievements
 * are never returned on public Learn profiles or public share endpoints.
 */

export const MAX_FEATURED_BADGES = 6;

export type UnlockedAchievement = {
  slug: string;
  name: string;
  description: string;
  icon: string;
  xp: number;
  unlockedAt: Date;
  category: AchievementCategory;
  rarity: Rarity;
  titleReward: string | null;
  shareSlug: string | null;
};

export type AchievementProgress = {
  slug: string;
  name: string;
  description: string;
  icon: string;
  xp: number;
  unlockedAt: Date | null;
  current: number;
  threshold: number;
  category: AchievementCategory;
  rarity: Rarity;
  titleReward: string | null;
  isSecret: boolean;
  isCampusOnly: boolean;
  featured: boolean;
  shareSlug: string | null;
};

export type AchievementCounters = {
  problemsSolved: number;
  easySolved: number;
  mediumSolved: number;
  hardSolved: number;
  currentStreak: number;
  longestStreak: number;
  patternsMastered: number;
  coursesCompleted: number;
  reviewsCleared: number;
  assessmentsSubmitted: number;
  interviewsCompleted: number;
  languagesUsed: number;
  studyPlansCompleted: number;
  contestsJoined: number;
  contestPodiums: number;
  dailyCompleted: number;
};

export async function readAchievementCounters(
  userId: string
): Promise<AchievementCounters> {
  const [
    problemsSolved,
    easySolved,
    mediumSolved,
    hardSolved,
    profile,
    patternsMastered,
    reviewsCleared,
    assessmentsSubmitted,
    interviewsCompleted,
    acceptedLangs,
    contestsJoined,
  ] = await prisma.$transaction([
    prisma.userProblemProgress.count({ where: { userId, status: "SOLVED" } }),
    prisma.userProblemProgress.count({
      where: { userId, status: "SOLVED", problem: { difficulty: "EASY" } },
    }),
    prisma.userProblemProgress.count({
      where: { userId, status: "SOLVED", problem: { difficulty: "MEDIUM" } },
    }),
    prisma.userProblemProgress.count({
      where: { userId, status: "SOLVED", problem: { difficulty: "HARD" } },
    }),
    prisma.profile.findUnique({
      where: { userId },
      select: { currentStreak: true, longestStreak: true },
    }),
    prisma.userPatternMastery.count({
      where: { userId, score: { gte: PATTERN_MASTERY_THRESHOLD } },
    }),
    prisma.reviewItem.count({ where: { userId, totalReviews: { gt: 0 } } }),
    prisma.assessmentAttempt.count({
      where: { userId, finish: "SUBMITTED", answers: { some: {} } },
    }),
    prisma.interviewSession.count({
      where: { userId, evaluation: { isNot: null } },
    }),
    prisma.submission.groupBy({
      by: ["language"],
      where: { userId, status: "ACCEPTED" },
      orderBy: { language: "asc" },
    }),
    prisma.contestEntry.count({ where: { userId } }),
  ]);

  const coursesCompleted = await countCompletedCourses(userId);
  const studyPlansCompleted = await countCompletedStudyPlans(userId);

  return {
    problemsSolved,
    easySolved,
    mediumSolved,
    hardSolved,
    currentStreak: profile?.currentStreak ?? 0,
    longestStreak: profile?.longestStreak ?? 0,
    patternsMastered,
    coursesCompleted,
    reviewsCleared,
    assessmentsSubmitted,
    interviewsCompleted,
    languagesUsed: acceptedLangs.length,
    studyPlansCompleted,
    contestsJoined,
    contestPodiums: 0,
    dailyCompleted: 0,
  };
}

async function countCompletedCourses(userId: string): Promise<number> {
  const completed = await prisma.userChapterProgress.findMany({
    where: { userId, status: "COMPLETED" },
    select: { chapterId: true },
  });
  if (completed.length === 0) return 0;

  const chapters = await prisma.chapter.findMany({
    where: { status: "PUBLISHED" },
    select: { id: true, section: { select: { courseId: true } } },
  });
  if (chapters.length === 0) return 0;

  const done = new Set(completed.map((row) => row.chapterId));
  const totals = new Map<string, { total: number; done: number }>();
  for (const chapter of chapters) {
    const courseId = chapter.section.courseId;
    const entry = totals.get(courseId) ?? { total: 0, done: 0 };
    entry.total += 1;
    if (done.has(chapter.id)) entry.done += 1;
    totals.set(courseId, entry);
  }

  let courses = 0;
  for (const entry of totals.values()) {
    if (entry.total > 0 && entry.done >= entry.total) courses += 1;
  }
  return courses;
}

async function countCompletedStudyPlans(userId: string): Promise<number> {
  const plans = await prisma.studyPlan.findMany({
    where: { status: "PUBLISHED" },
    select: { items: { select: { problemId: true } } },
  });
  if (plans.length === 0) return 0;

  const allIds = [...new Set(plans.flatMap((p) => p.items.map((i) => i.problemId)))];
  if (allIds.length === 0) return 0;

  const solvedRows = await prisma.userProblemProgress.findMany({
    where: { userId, status: "SOLVED", problemId: { in: allIds } },
    select: { problemId: true },
  });
  const solvedSet = new Set(solvedRows.map((r) => r.problemId));

  let completed = 0;
  for (const plan of plans) {
    if (
      plan.items.length > 0 &&
      plan.items.every((item) => solvedSet.has(item.problemId))
    ) {
      completed += 1;
    }
  }
  return completed;
}

function counterFor(
  kind: AchievementKind,
  slug: string,
  counters: AchievementCounters
): number {
  switch (kind) {
    case "PROBLEMS_SOLVED":
      return counters.problemsSolved;
    case "DIFFICULTY_MILESTONE":
      if (slug.includes("hard")) return counters.hardSolved;
      if (slug.includes("medium")) return counters.mediumSolved;
      if (slug.includes("easy")) return counters.easySolved;
      return 0;
    case "STREAK":
      return Math.max(counters.currentStreak, counters.longestStreak);
    case "PATTERN_MASTERY":
      return counters.patternsMastered;
    case "COURSE_COMPLETION":
      return counters.coursesCompleted;
    case "REVIEW_CONSISTENCY":
      return counters.reviewsCleared;
    case "ASSESSMENT_COMPLETED":
      return counters.assessmentsSubmitted;
    case "INTERVIEW_COMPLETED":
      return counters.interviewsCompleted;
    case "LANGUAGES_USED":
      return counters.languagesUsed;
    case "STUDY_PLAN_COMPLETED":
      return counters.studyPlansCompleted;
    case "CONTEST_PARTICIPATION":
      return counters.contestsJoined;
    case "CONTEST_PODIUM":
      return counters.contestPodiums;
    case "DAILY_CHALLENGE":
      return counters.dailyCompleted;
    case "SPECIAL":
      return 0;
    default:
      return 0;
  }
}

function makeShareSlug(slug: string): string {
  return `${slug.slice(0, 24)}-${randomBytes(5).toString("hex")}`;
}

export async function awardAchievements(
  userId: string
): Promise<UnlockedAchievement[]> {
  try {
    const [definitions, already] = await prisma.$transaction([
      prisma.achievement.findMany({
        where: { active: true },
        orderBy: { order: "asc" },
        select: {
          id: true,
          slug: true,
          name: true,
          description: true,
          kind: true,
          threshold: true,
          icon: true,
          xp: true,
          category: true,
          rarity: true,
          titleReward: true,
          limitedStart: true,
          limitedEnd: true,
        },
      }),
      prisma.userAchievement.findMany({
        where: { userId },
        select: { achievementId: true },
      }),
    ]);

    const held = new Set(already.map((row) => row.achievementId));
    if (held.size >= definitions.length) return [];

    const now = new Date();
    const counters = await readAchievementCounters(userId);
    const earned = definitions.filter((definition) => {
      if (held.has(definition.id)) return false;
      if (definition.limitedStart && now < definition.limitedStart) return false;
      if (definition.limitedEnd && now > definition.limitedEnd) return false;
      return counterFor(definition.kind, definition.slug, counters) >= definition.threshold;
    });

    if (earned.length === 0) return [];

    const created = earned.map((definition) => ({
      userId,
      achievementId: definition.id,
      shareSlug: makeShareSlug(definition.slug),
    }));

    await prisma.userAchievement.createMany({
      data: created,
      skipDuplicates: true,
    });

    const shareByAch = new Map(created.map((c) => [c.achievementId, c.shareSlug]));

    for (const definition of earned) {
      if (definition.xp > 0) {
        await prisma.xpLedger
          .create({
            data: {
              userId,
              sourceKey: `achievement:${userId}:${definition.id}`,
              kind: "ACHIEVEMENT",
              amount: definition.xp,
              label: `Unlocked ${definition.name}`,
            },
          })
          .catch(() => {});
      }
      await notifyQuietly({
        userId,
        kind: "MILESTONE",
        title: definition.name,
        body: definition.description,
        href: "/achievements",
      });
    }

    return earned.map((definition) => ({
      slug: definition.slug,
      name: definition.name,
      description: definition.description,
      icon: definition.icon,
      xp: definition.xp,
      unlockedAt: now,
      category: normalizeCategory(definition.category),
      rarity: normalizeRarity(definition.rarity),
      titleReward: definition.titleReward,
      shareSlug: shareByAch.get(definition.id) ?? null,
    }));
  } catch (error) {
    console.error("[achievements] award pass failed", error);
    return [];
  }
}

export async function listAchievements(
  userId: string
): Promise<AchievementProgress[]> {
  const [definitions, held] = await prisma.$transaction([
    prisma.achievement.findMany({
      where: { active: true },
      orderBy: { order: "asc" },
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        kind: true,
        threshold: true,
        icon: true,
        xp: true,
        category: true,
        rarity: true,
        titleReward: true,
        isSecret: true,
        isCampusOnly: true,
      },
    }),
    prisma.userAchievement.findMany({
      where: { userId },
      select: {
        achievementId: true,
        unlockedAt: true,
        featured: true,
        shareSlug: true,
      },
    }),
  ]);

  const counters = await readAchievementCounters(userId);
  const heldMap = new Map(held.map((row) => [row.achievementId, row]));

  return definitions.map((definition) => {
    const owned = heldMap.get(definition.id);
    const unlocked = Boolean(owned);
    const hidden = definition.isSecret && !unlocked;

    return {
      slug: definition.slug,
      name: hidden ? "Secret Achievement" : definition.name,
      description: hidden
        ? "Keep exploring Tech Epitome to uncover this hidden milestone."
        : definition.description,
      icon: hidden ? "Lock" : definition.icon,
      xp: definition.xp,
      unlockedAt: owned?.unlockedAt ?? null,
      current: hidden
        ? 0
        : Math.min(
            counterFor(definition.kind, definition.slug, counters),
            definition.threshold
          ),
      threshold: hidden ? 1 : definition.threshold,
      category: normalizeCategory(definition.category),
      rarity: normalizeRarity(definition.rarity),
      titleReward: definition.titleReward,
      isSecret: definition.isSecret,
      isCampusOnly: definition.isCampusOnly,
      featured: owned?.featured ?? false,
      shareSlug: owned?.shareSlug ?? null,
    };
  });
}

/**
 * Ensures an unlocked achievement has a stable share slug and toggles its
 * pinned showcase flag (max 6 featured badges per user).
 */
export async function toggleFeaturedBadge(
  userId: string,
  achievementSlug: string
): Promise<{ ok: true; featured: boolean } | { ok: false; error: string }> {
  const row = await prisma.userAchievement.findFirst({
    where: { userId, achievement: { slug: achievementSlug } },
    select: { id: true, featured: true, shareSlug: true },
  });
  if (!row) return { ok: false, error: "Achievement not unlocked yet." };

  const next = !row.featured;
  if (next) {
    const count = await prisma.userAchievement.count({
      where: { userId, featured: true },
    });
    if (count >= MAX_FEATURED_BADGES) {
      return {
        ok: false,
        error: `You can pin up to ${MAX_FEATURED_BADGES} featured badges.`,
      };
    }
  }

  await prisma.userAchievement.update({
    where: { id: row.id },
    data: {
      featured: next,
      shareSlug: row.shareSlug ?? makeShareSlug(achievementSlug),
    },
  });
  return { ok: true, featured: next };
}

/** Ensures a stable public share slug exists for an earned, non-Campus badge. */
export async function ensureBadgeShareSlug(
  userId: string,
  achievementSlug: string
): Promise<string | null> {
  const row = await prisma.userAchievement.findFirst({
    where: {
      userId,
      achievement: { slug: achievementSlug, isCampusOnly: false },
    },
    select: { id: true, shareSlug: true },
  });
  if (!row) return null;
  if (row.shareSlug) return row.shareSlug;
  const slug = makeShareSlug(achievementSlug);
  await prisma.userAchievement.update({
    where: { id: row.id },
    data: { shareSlug: slug },
  });
  return slug;
}

/**
 * Public server-verified badge lookup for `/badges/[slug]` and SVG share card.
 * Never returns Campus-only badges or private email addresses.
 */
export async function getPublicBadgeByShareSlug(shareSlug: string) {
  const row = await prisma.userAchievement.findUnique({
    where: { shareSlug },
    select: {
      unlockedAt: true,
      shareSlug: true,
      user: { select: { name: true, profile: { select: { username: true } } } },
      achievement: {
        select: {
          slug: true,
          name: true,
          description: true,
          icon: true,
          xp: true,
          category: true,
          rarity: true,
          titleReward: true,
          isCampusOnly: true,
        },
      },
    },
  });
  if (!row || row.achievement.isCampusOnly) return null;

  return {
    shareSlug: row.shareSlug!,
    unlockedAt: row.unlockedAt,
    holderName: row.user.profile?.username ?? row.user.name ?? "Tech Epitome Learner",
    username: row.user.profile?.username ?? null,
    achievement: {
      slug: row.achievement.slug,
      name: row.achievement.name,
      description: row.achievement.description,
      icon: row.achievement.icon,
      xp: row.achievement.xp,
      category: normalizeCategory(row.achievement.category),
      rarity: normalizeRarity(row.achievement.rarity),
      titleReward: row.achievement.titleReward,
    },
  };
}
