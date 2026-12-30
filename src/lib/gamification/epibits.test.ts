import { describe, expect, it } from "vitest";

import {
  canPurchaseHint,
  daysBetweenDateKeys,
  hintCostForOrder,
  localDateKey,
  safeTimeZone,
  sortDailyStreakers,
} from "./epibits";

describe("EpiBits & Daily Streakers engine", () => {
  it("resolves progressive hint costs safely", () => {
    expect(hintCostForOrder(1)).toBe(2);
    expect(hintCostForOrder(2)).toBe(4);
    expect(hintCostForOrder(3)).toBe(6);
  });

  it("handles timezone conversion and DST-immune date diffs", () => {
    expect(safeTimeZone("Invalid/Zone")).toBe("UTC");
    expect(safeTimeZone("Asia/Kolkata")).toBe("Asia/Kolkata");

    // 2026-12-30T20:00:00Z is already 2026-12-31 in IST (+05:30).
    const instant = new Date("2026-12-30T20:00:00Z");
    expect(localDateKey(instant, "UTC")).toBe("2026-12-30");
    expect(localDateKey(instant, "Asia/Kolkata")).toBe("2026-12-31");

    expect(daysBetweenDateKeys("2026-12-30", "2026-12-31")).toBe(1);
    expect(daysBetweenDateKeys("2026-12-30", "2026-12-30")).toBe(0);
    expect(daysBetweenDateKeys("2026-12-28", "2026-12-30")).toBe(2);
  });

  it("enforces atomic hint purchase eligibility", () => {
    expect(
      canPurchaseHint({ balance: 10, cost: 2, hasContent: false, alreadyPurchased: false })
    ).toEqual({ allowed: false, reason: "empty" });

    expect(
      canPurchaseHint({ balance: 0, cost: 4, hasContent: true, alreadyPurchased: true })
    ).toEqual({ allowed: true, free: true });

    expect(
      canPurchaseHint({ balance: 1, cost: 2, hasContent: true, alreadyPurchased: false })
    ).toEqual({ allowed: false, reason: "insufficient" });

    expect(
      canPurchaseHint({ balance: 2, cost: 2, hasContent: true, alreadyPurchased: false })
    ).toEqual({ allowed: true, free: false });
  });

  it("ranks active streakers above expired streakers deterministically", () => {
    const sorted = sortDailyStreakers([
      {
        username: "expired-high",
        currentStreak: 30,
        activeStreak: false,
        longestStreak: 30,
        activeDaysRecent: 5,
        solvedToday: 0,
        problemsSolved: 100,
        totalXp: 1000,
      },
      {
        username: "zeta",
        currentStreak: 7,
        activeStreak: true,
        longestStreak: 10,
        activeDaysRecent: 7,
        solvedToday: 1,
        problemsSolved: 20,
        totalXp: 300,
      },
      {
        username: "alpha",
        currentStreak: 7,
        activeStreak: true,
        longestStreak: 10,
        activeDaysRecent: 7,
        solvedToday: 1,
        problemsSolved: 20,
        totalXp: 300,
      },
      {
        username: "leader",
        currentStreak: 12,
        activeStreak: true,
        longestStreak: 15,
        activeDaysRecent: 7,
        solvedToday: 2,
        problemsSolved: 40,
        totalXp: 600,
      },
    ]);

    expect(sorted.map((r) => r.username)).toEqual([
      "leader",
      "alpha",
      "zeta",
      "expired-high",
    ]);
  });
});
