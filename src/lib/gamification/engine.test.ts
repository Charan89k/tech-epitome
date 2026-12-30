import { describe, expect, it } from "vitest";

import {
  computeDeveloperRank,
  computeLevelFromXp,
  levelTitle,
  questPeriodKey,
  renderBadgeCardSvg,
  renderGitHubStatsSvg,
  totalXpForLevel,
} from "./engine";

describe("gamification engine", () => {
  it("computes progressive XP level curve and titles accurately", () => {
    expect(totalXpForLevel(1)).toBe(0);
    expect(totalXpForLevel(2)).toBe(100);
    expect(totalXpForLevel(10)).toBeGreaterThan(totalXpForLevel(5));

    const start = computeLevelFromXp(0);
    expect(start.level).toBe(1);
    expect(start.title).toBe("Beginner");
    expect(start.progressPercent).toBe(0);

    const mid = computeLevelFromXp(150);
    expect(mid.level).toBe(2);
    expect(mid.xpIntoLevel).toBe(50);

    expect(levelTitle(5)).toBe("Apprentice");
    expect(levelTitle(10)).toBe("Developer");
    expect(levelTitle(20)).toBe("Engineer");
    expect(levelTitle(35)).toBe("Specialist");
    expect(levelTitle(50)).toBe("Expert");
    expect(levelTitle(75)).toBe("Master");
    expect(levelTitle(100)).toBe("Grandmaster");
  });

  it("evaluates independent developer rank using real multi-signal criteria", () => {
    const bronze = computeDeveloperRank({
      problemsSolved: 5,
      mediumSolved: 1,
      hardSolved: 0,
      patternsMastered: 0,
      coursesCompleted: 0,
      longestStreak: 1,
    });
    expect(bronze.current.shortName).toBe("Bronze");
    expect(bronze.next?.shortName).toBe("Silver");
    expect(bronze.requirements.length).toBeGreaterThan(0);

    const silver = computeDeveloperRank({
      problemsSolved: 12,
      mediumSolved: 3,
      hardSolved: 0,
      patternsMastered: 1,
      coursesCompleted: 0,
      longestStreak: 4,
    });
    expect(silver.current.shortName).toBe("Silver");
    expect(silver.next?.shortName).toBe("Gold");
  });

  it("builds deterministic UTC quest period keys", () => {
    const d = new Date("2026-12-30T10:00:00Z");
    expect(questPeriodKey("DAILY", d)).toBe("2026-12-30");
    expect(questPeriodKey("MONTHLY", d)).toBe("2026-12");
    expect(questPeriodKey("WEEKLY", d)).toMatch(/^2026-W\d{2}$/);
  });

  it("XML-escapes user strings inside generated SVG embeds", () => {
    const statsSvg = renderGitHubStatsSvg({
      username: 'ada<script>alert(1)</script>',
      level: 5,
      title: "Apprentice",
      rankName: "Silver Developer",
      rankAccent: "#94a3b8",
      totalXp: 820,
      solved: 22,
      streak: 7,
      badges: 4,
    });
    expect(statsSvg).not.toContain("<script>");
    expect(statsSvg).toContain("&lt;script&gt;");

    const cardSvg = renderBadgeCardSvg({
      name: 'First "Forge"',
      description: "Solved 1 problem <ever>",
      rarity: "EPIC",
      displayName: "Ada & Co",
      earnedDate: "Dec 30, 2026",
      xp: 100,
    });
    expect(cardSvg).not.toContain("<ever>");
    expect(cardSvg).toContain("Ada &amp; Co");
  });
});
