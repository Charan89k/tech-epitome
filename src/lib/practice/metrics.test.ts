import { describe, expect, it } from "vitest";

import {
  computeAcceptanceRate,
  computeDifficultyBreakdown,
  computeProgressStats,
  computeTopicBreakdown,
  formatAcceptanceRate,
  moveItemId,
  slugifyPracticeTitle,
} from "./metrics";

describe("practice metrics", () => {
  it("slugifies titles safely", () => {
    expect(slugifyPracticeTitle("My DSA Revision — 2026!")).toBe(
      "my-dsa-revision-2026"
    );
    expect(slugifyPracticeTitle("   ")).toBe("list");
  });

  it("computes real acceptance rates and formats zero-submission problems honestly", () => {
    expect(computeAcceptanceRate(0, 0)).toBeNull();
    expect(formatAcceptanceRate(null)).toBe("—");
    expect(computeAcceptanceRate(3, 8)).toBe(37.5);
    expect(formatAcceptanceRate(37.5)).toBe("37.5%");
    // Clamps anomalous input safely.
    expect(computeAcceptanceRate(10, 5)).toBe(100);
  });

  it("computes difficulty and topic breakdowns accurately", () => {
    const items = [
      {
        difficulty: "EASY" as const,
        topics: [
          { slug: "arrays", name: "Arrays" },
          { slug: "hash-table", name: "Hash Table" },
        ],
      },
      {
        difficulty: "MEDIUM" as const,
        topics: [{ slug: "arrays", name: "Arrays" }],
      },
      { difficulty: "HARD" as const, topics: [] },
    ];

    expect(computeDifficultyBreakdown(items)).toEqual({
      EASY: 1,
      MEDIUM: 1,
      HARD: 1,
      total: 3,
    });
    expect(computeTopicBreakdown(items)).toEqual([
      { slug: "arrays", name: "Arrays", count: 2 },
      { slug: "hash-table", name: "Hash Table", count: 1 },
    ]);
  });

  it("computes progress stats and percentages accurately", () => {
    expect(computeProgressStats([])).toEqual({
      solved: 0,
      attempted: 0,
      total: 0,
      percent: 0,
    });
    expect(
      computeProgressStats([
        { status: "SOLVED" },
        { status: "ATTEMPTED" },
        { status: "NOT_STARTED" },
        { status: "SOLVED" },
      ])
    ).toEqual({ solved: 2, attempted: 1, total: 4, percent: 50 });
  });

  it("reorders item IDs safely without dropping elements", () => {
    expect(moveItemId(["a", "b", "c"], "b", "up")).toEqual(["b", "a", "c"]);
    expect(moveItemId(["a", "b", "c"], "b", "down")).toEqual(["a", "c", "b"]);
    expect(moveItemId(["a", "b", "c"], "a", "up")).toEqual(["a", "b", "c"]);
    expect(moveItemId(["a", "b", "c"], "c", "down")).toEqual(["a", "b", "c"]);
    expect(moveItemId(["a", "b"], "missing", "up")).toEqual(["a", "b"]);
  });
});
