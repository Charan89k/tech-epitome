/**
 * Pure EpiBits (EB), progressive hint cost, timezone-safe streak boundary,
 * and Daily Streakers ranking rules.
 */

export type EpiBitsConfig = {
  solveReward: number;
  dailyChallengeBonus: number;
  weeklyQuestBonus: number;
  hint1Cost: number;
  hint2Cost: number;
  hint3Cost: number;
};

export const DEFAULT_EPIBITS_CONFIG: EpiBitsConfig = {
  solveReward: 1,
  dailyChallengeBonus: 3,
  weeklyQuestBonus: 5,
  hint1Cost: 2,
  hint2Cost: 4,
  hint3Cost: 6,
};

export const HINT_LABELS = {
  1: "Gentle Nudge",
  2: "Approach",
  3: "Detailed Guidance",
} as const;

export function hintCostForOrder(order: number, config: EpiBitsConfig = DEFAULT_EPIBITS_CONFIG): number {
  if (order === 1) return Math.max(0, config.hint1Cost);
  if (order === 2) return Math.max(0, config.hint2Cost);
  return Math.max(0, config.hint3Cost);
}

/** Validates an IANA timezone name, falling back cleanly to `"UTC"`. */
export function safeTimeZone(tz: string | null | undefined): string {
  if (!tz) return "UTC";
  try {
    Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

/**
 * Returns `YYYY-MM-DD` for `date` in the user's configured timezone.
 * DST-safe because it formats calendar fields directly via `Intl.DateTimeFormat`.
 */
export function localDateKey(date: Date, timeZone?: string | null): string {
  const tz = safeTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

/** Pure UTC calendar-day delta between two `YYYY-MM-DD` keys (immune to DST). */
export function daysBetweenDateKeys(prevKey: string, nextKey: string): number {
  const parse = (k: string) => {
    const [y, m, d] = k.split("-").map(Number);
    return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  };
  return Math.round((parse(nextKey) - parse(prevKey)) / 86_400_000);
}

export function canPurchaseHint(params: {
  balance: number;
  cost: number;
  hasContent: boolean;
  alreadyPurchased: boolean;
}): { allowed: true; free: boolean } | { allowed: false; reason: "empty" | "insufficient" } {
  if (!params.hasContent) return { allowed: false, reason: "empty" };
  if (params.alreadyPurchased) return { allowed: true, free: true };
  if (params.balance < params.cost) return { allowed: false, reason: "insufficient" };
  return { allowed: true, free: false };
}

export type StreakerRow = {
  username: string;
  currentStreak: number;
  activeStreak: boolean;
  longestStreak: number;
  activeDaysRecent: number;
  solvedToday: number;
  problemsSolved: number;
  totalXp: number;
};

/**
 * Deterministic Daily Streakers ranking:
 * 1. Active streak strictly above expired streak
 * 2. Current streak descending
 * 3. Recent qualifying activity days descending
 * 4. Total problems solved descending
 * 5. Username ascending (deterministic final tie-breaker)
 */
export function sortDailyStreakers(rows: StreakerRow[]): StreakerRow[] {
  return [...rows].sort((a, b) => {
    if (a.activeStreak !== b.activeStreak) return a.activeStreak ? -1 : 1;
    if (b.currentStreak !== a.currentStreak) return b.currentStreak - a.currentStreak;
    if (b.activeDaysRecent !== a.activeDaysRecent) {
      return b.activeDaysRecent - a.activeDaysRecent;
    }
    if (b.problemsSolved !== a.problemsSolved) return b.problemsSolved - a.problemsSolved;
    return a.username.localeCompare(b.username);
  });
}
