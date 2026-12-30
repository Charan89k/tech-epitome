import type { Difficulty, ProblemStatus } from "@/generated/prisma/enums";

export const VERIFICATION_LABELS = {
  CURATED: "Editorial curation",
  COMMUNITY_REPORTED: "Community reported",
  VERIFIED: "Verified",
} as const;

export const LEVEL_LABELS = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
} as const;

/** Safe URL slug from user-entered list/plan/company title. */
export function slugifyPracticeTitle(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || "list";
}

/**
 * Real acceptance rate computed strictly from actual `Submission` rows.
 * Returns `null` when a problem has zero submissions so the UI renders "—"
 * instead of fabricating a percentage.
 */
export function computeAcceptanceRate(
  accepted: number,
  total: number
): number | null {
  if (!Number.isFinite(total) || total <= 0) return null;
  if (!Number.isFinite(accepted) || accepted < 0) return null;
  const clamped = Math.min(accepted, total);
  return Math.round((clamped / total) * 1000) / 10;
}

export function formatAcceptanceRate(rate: number | null): string {
  if (rate === null) return "—";
  return `${rate.toFixed(1)}%`;
}

export type DifficultyBreakdown = {
  EASY: number;
  MEDIUM: number;
  HARD: number;
  total: number;
};

export function computeDifficultyBreakdown(
  items: { difficulty: Difficulty }[]
): DifficultyBreakdown {
  const counts: DifficultyBreakdown = { EASY: 0, MEDIUM: 0, HARD: 0, total: 0 };
  for (const item of items) {
    counts[item.difficulty] += 1;
    counts.total += 1;
  }
  return counts;
}

export function computeTopicBreakdown(
  items: { topics: { slug: string; name: string }[] }[]
): { slug: string; name: string; count: number }[] {
  const map = new Map<string, { slug: string; name: string; count: number }>();
  for (const item of items) {
    for (const topic of item.topics) {
      const existing = map.get(topic.slug);
      if (existing) existing.count += 1;
      else map.set(topic.slug, { slug: topic.slug, name: topic.name, count: 1 });
    }
  }
  return [...map.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name)
  );
}

export function computeProgressStats(items: { status: ProblemStatus }[]): {
  solved: number;
  attempted: number;
  total: number;
  percent: number;
} {
  let solved = 0;
  let attempted = 0;
  for (const item of items) {
    if (item.status === "SOLVED") solved += 1;
    else if (item.status === "ATTEMPTED") attempted += 1;
  }
  const total = items.length;
  const percent = total > 0 ? Math.round((solved / total) * 100) : 0;
  return { solved, attempted, total, percent };
}

/** Moves an item one slot up or down, returning the new ordered ID list. */
export function moveItemId(
  ids: string[],
  targetId: string,
  direction: "up" | "down"
): string[] {
  const idx = ids.indexOf(targetId);
  if (idx === -1) return ids;
  const nextIdx = direction === "up" ? idx - 1 : idx + 1;
  if (nextIdx < 0 || nextIdx >= ids.length) return ids;
  const copy = [...ids];
  const [moved] = copy.splice(idx, 1);
  copy.splice(nextIdx, 0, moved!);
  return copy;
}
