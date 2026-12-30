/**
 * Pure gamification engine: rarity hierarchy, progressive XP leveling curve,
 * independent developer rank criteria, period keys, and XSS-safe SVG embeds.
 */

export const RARITIES = [
  "COMMON",
  "UNCOMMON",
  "RARE",
  "EPIC",
  "LEGENDARY",
  "MYTHIC",
  "EXCLUSIVE",
] as const;

export type Rarity = (typeof RARITIES)[number];

export const CATEGORIES = [
  "CODING",
  "CONSISTENCY",
  "LEARNING",
  "COMPETITION",
  "SPECIAL",
  "CAMPUS",
] as const;

export type AchievementCategory = (typeof CATEGORIES)[number];

export const RARITY_META: Record<
  Rarity,
  {
    label: string;
    rank: number;
    border: string;
    bg: string;
    text: string;
    stroke: string;
    glow: string;
  }
> = {
  COMMON: {
    label: "Common",
    rank: 1,
    border: "border-border",
    bg: "bg-muted/40",
    text: "text-muted-foreground",
    stroke: "#94a3b8",
    glow: "#64748b",
  },
  UNCOMMON: {
    label: "Uncommon",
    rank: 2,
    border: "border-emerald-500/35",
    bg: "bg-emerald-500/8",
    text: "text-emerald-400",
    stroke: "#34d399",
    glow: "#10b981",
  },
  RARE: {
    label: "Rare",
    rank: 3,
    border: "border-sky-500/40",
    bg: "bg-sky-500/8",
    text: "text-sky-400",
    stroke: "#38bdf8",
    glow: "#0ea5e9",
  },
  EPIC: {
    label: "Epic",
    rank: 4,
    border: "border-indigo-500/45",
    bg: "bg-indigo-500/10",
    text: "text-indigo-300",
    stroke: "#818cf8",
    glow: "#6366f1",
  },
  LEGENDARY: {
    label: "Legendary",
    rank: 5,
    border: "border-amber-500/50",
    bg: "bg-amber-500/10",
    text: "text-amber-300",
    stroke: "#fbbf24",
    glow: "#f59e0b",
  },
  MYTHIC: {
    label: "Mythic",
    rank: 6,
    border: "border-rose-500/55",
    bg: "bg-rose-500/10",
    text: "text-rose-300",
    stroke: "#fb7185",
    glow: "#f43f5e",
  },
  EXCLUSIVE: {
    label: "Exclusive",
    rank: 7,
    border: "border-cyan-400/60",
    bg: "bg-cyan-400/10",
    text: "text-cyan-300",
    stroke: "#22d3ee",
    glow: "#06b6d4",
  },
};

export const CATEGORY_LABELS: Record<AchievementCategory, string> = {
  CODING: "Coding",
  CONSISTENCY: "Consistency",
  LEARNING: "Learning",
  COMPETITION: "Competition",
  SPECIAL: "Special",
  CAMPUS: "Campus",
};

export function normalizeRarity(value: string | null | undefined): Rarity {
  return RARITIES.includes(value as Rarity) ? (value as Rarity) : "COMMON";
}

export function normalizeCategory(
  value: string | null | undefined
): AchievementCategory {
  return CATEGORIES.includes(value as AchievementCategory)
    ? (value as AchievementCategory)
    : "CODING";
}

// --- XP & Leveling Curve ---------------------------------------------------

/** Total cumulative XP required to REACH `level` (level 1 starts at 0 XP). */
export function totalXpForLevel(level: number): number {
  const n = Math.max(1, Math.floor(level));
  if (n <= 1) return 0;
  // Smooth progressive quadratic curve: L2=100, L5=700, L10=2,550, L20=9,800, L50=56,000
  return Math.round(50 * (n - 1) * (n - 1) + 50 * (n - 1));
}

export function levelTitle(level: number): string {
  if (level >= 100) return "Grandmaster";
  if (level >= 75) return "Master";
  if (level >= 50) return "Expert";
  if (level >= 35) return "Specialist";
  if (level >= 20) return "Engineer";
  if (level >= 10) return "Developer";
  if (level >= 5) return "Apprentice";
  return "Beginner";
}

export type LevelState = {
  level: number;
  title: string;
  totalXp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpNeeded: number;
  progressPercent: number;
};

export function computeLevelFromXp(rawXp: number): LevelState {
  const totalXp = Math.max(0, Math.floor(Number.isFinite(rawXp) ? rawXp : 0));
  let level = 1;
  while (totalXpForLevel(level + 1) <= totalXp && level < 500) {
    level += 1;
  }
  const currentLevelXp = totalXpForLevel(level);
  const nextLevelXp = totalXpForLevel(level + 1);
  const span = Math.max(1, nextLevelXp - currentLevelXp);
  const xpIntoLevel = totalXp - currentLevelXp;
  return {
    level,
    title: levelTitle(level),
    totalXp,
    currentLevelXp,
    nextLevelXp,
    xpIntoLevel,
    xpNeeded: Math.max(0, nextLevelXp - totalXp),
    progressPercent: Math.min(100, Math.round((xpIntoLevel / span) * 100)),
  };
}

// --- Independent Developer Rank --------------------------------------------

export type DeveloperRankInput = {
  problemsSolved: number;
  mediumSolved: number;
  hardSolved: number;
  patternsMastered: number;
  coursesCompleted: number;
  longestStreak: number;
};

export type RankTier = {
  name: string;
  shortName: string;
  accent: string;
  minSolved: number;
  minMedium: number;
  minHard: number;
  minPatterns: number;
  minCourses: number;
  minStreak: number;
};

export const DEVELOPER_RANKS: RankTier[] = [
  { name: "Bronze Developer", shortName: "Bronze", accent: "#cd7f32", minSolved: 0, minMedium: 0, minHard: 0, minPatterns: 0, minCourses: 0, minStreak: 0 },
  { name: "Silver Developer", shortName: "Silver", accent: "#94a3b8", minSolved: 10, minMedium: 2, minHard: 0, minPatterns: 1, minCourses: 0, minStreak: 3 },
  { name: "Gold Developer", shortName: "Gold", accent: "#fbbf24", minSolved: 35, minMedium: 10, minHard: 1, minPatterns: 3, minCourses: 0, minStreak: 7 },
  { name: "Platinum Developer", shortName: "Platinum", accent: "#22d3ee", minSolved: 75, minMedium: 25, minHard: 5, minPatterns: 6, minCourses: 1, minStreak: 14 },
  { name: "Diamond Developer", shortName: "Diamond", accent: "#818cf8", minSolved: 150, minMedium: 50, minHard: 15, minPatterns: 10, minCourses: 1, minStreak: 30 },
  { name: "Master Developer", shortName: "Master", accent: "#a855f7", minSolved: 300, minMedium: 100, minHard: 40, minPatterns: 14, minCourses: 2, minStreak: 60 },
  { name: "Grandmaster Developer", shortName: "Grandmaster", accent: "#fb7185", minSolved: 500, minMedium: 175, minHard: 75, minPatterns: 16, minCourses: 3, minStreak: 100 },
];

export type DeveloperRankState = {
  current: RankTier;
  next: RankTier | null;
  requirements: { label: string; current: number; target: number; met: boolean }[];
  overallPercent: number;
};

export function computeDeveloperRank(input: DeveloperRankInput): DeveloperRankState {
  let idx = 0;
  for (let i = 0; i < DEVELOPER_RANKS.length; i += 1) {
    const tier = DEVELOPER_RANKS[i]!;
    const met =
      input.problemsSolved >= tier.minSolved &&
      input.mediumSolved >= tier.minMedium &&
      input.hardSolved >= tier.minHard &&
      input.patternsMastered >= tier.minPatterns &&
      input.coursesCompleted >= tier.minCourses &&
      input.longestStreak >= tier.minStreak;
    if (met) idx = i;
    else break;
  }

  const current = DEVELOPER_RANKS[idx]!;
  const next = DEVELOPER_RANKS[idx + 1] ?? null;

  if (!next) {
    return { current, next: null, requirements: [], overallPercent: 100 };
  }

  const reqs = [
    { label: "Problems solved", current: input.problemsSolved, target: next.minSolved },
    { label: "Medium solved", current: input.mediumSolved, target: next.minMedium },
    { label: "Hard solved", current: input.hardSolved, target: next.minHard },
    { label: "Patterns mastered", current: input.patternsMastered, target: next.minPatterns },
    { label: "Courses completed", current: input.coursesCompleted, target: next.minCourses },
    { label: "Best streak (days)", current: input.longestStreak, target: next.minStreak },
  ]
    .filter((r) => r.target > 0)
    .map((r) => ({ ...r, met: r.current >= r.target }));

  const overallPercent =
    reqs.length === 0
      ? 100
      : Math.round(
          (reqs.reduce((acc, r) => acc + Math.min(1, r.current / r.target), 0) /
            reqs.length) *
            100
        );

  return { current, next, requirements: reqs, overallPercent };
}

// --- Period keys (UTC-consistent) ------------------------------------------

export function questPeriodKey(cadence: string, now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  if (cadence === "MONTHLY") return `${y}-${m}`;
  if (cadence === "WEEKLY") {
    const startOfYear = new Date(Date.UTC(y, 0, 1));
    const dayOfYear = Math.floor((now.getTime() - startOfYear.getTime()) / 86_400_000);
    const week = String(Math.floor(dayOfYear / 7) + 1).padStart(2, "0");
    return `${y}-W${week}`;
  }
  return `${y}-${m}-${d}`;
}

// --- Safe SVG generators (strict XML escaping, zero private data) ----------

function xmlEscape(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function renderGitHubStatsSvg(params: {
  username: string;
  level: number;
  title: string;
  rankName: string;
  rankAccent: string;
  totalXp: number;
  solved: number;
  streak: number;
  badges: number;
}): string {
  const u = xmlEscape(params.username);
  const rank = xmlEscape(params.rankName);
  const title = xmlEscape(`Lv.${params.level} ${params.title}`);
  const accent = /^#[0-9a-fA-F]{6}$/.test(params.rankAccent)
    ? params.rankAccent
    : "#6557f5";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="460" height="164" viewBox="0 0 460 164" role="img" aria-label="${u} Tech Epitome Stats">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b1120"/>
      <stop offset="100%" stop-color="#111b2e"/>
    </linearGradient>
  </defs>
  <rect x="0.5" y="0.5" width="459" height="163" rx="12" fill="url(#bg)" stroke="#25324a"/>
  <rect x="0" y="0" width="460" height="3" rx="1.5" fill="${accent}"/>
  <text x="24" y="34" fill="#f3f6ff" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="16" font-weight="700">${u}</text>
  <text x="24" y="54" fill="${accent}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="11" font-weight="600">${rank} · ${title}</text>
  <text x="436" y="34" text-anchor="end" fill="#7e8aa3" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="11" font-weight="600">TECH EPITOME</text>
  <line x1="24" y1="70" x2="436" y2="70" stroke="#25324a"/>
  <g font-family="system-ui,-apple-system,Segoe UI,sans-serif">
    <text x="24" y="96" fill="#a4b0c6" font-size="11">Solved</text>
    <text x="24" y="122" fill="#f3f6ff" font-family="ui-monospace,monospace" font-size="22" font-weight="700">${params.solved}</text>
    <text x="132" y="96" fill="#a4b0c6" font-size="11">Total XP</text>
    <text x="132" y="122" fill="#f3f6ff" font-family="ui-monospace,monospace" font-size="22" font-weight="700">${params.totalXp}</text>
    <text x="252" y="96" fill="#a4b0c6" font-size="11">Streak</text>
    <text x="252" y="122" fill="#f3f6ff" font-family="ui-monospace,monospace" font-size="22" font-weight="700">${params.streak}d</text>
    <text x="352" y="96" fill="#a4b0c6" font-size="11">Badges</text>
    <text x="352" y="122" fill="#f3f6ff" font-family="ui-monospace,monospace" font-size="22" font-weight="700">${params.badges}</text>
  </g>
  <text x="24" y="148" fill="#7e8aa3" font-family="ui-monospace,monospace" font-size="10">techepitome.in/u/${u}</text>
</svg>`;
}

export function renderBadgeCardSvg(params: {
  name: string;
  description: string;
  rarity: Rarity;
  displayName: string;
  earnedDate: string;
  xp: number;
}): string {
  const meta = RARITY_META[params.rarity];
  const name = xmlEscape(params.name);
  const desc = xmlEscape(params.description.slice(0, 72));
  const holder = xmlEscape(params.displayName);
  const date = xmlEscape(params.earnedDate);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="190" viewBox="0 0 480 190" role="img" aria-label="${name} badge">
  <rect x="0.5" y="0.5" width="479" height="189" rx="14" fill="#0d1424" stroke="${meta.stroke}" stroke-opacity="0.55"/>
  <rect x="24" y="24" width="64" height="64" rx="14" fill="${meta.stroke}" fill-opacity="0.14" stroke="${meta.stroke}" stroke-width="1.5"/>
  <polygon points="56,36 74,47 74,67 56,78 38,67 38,47" fill="${meta.stroke}" fill-opacity="0.22" stroke="${meta.stroke}" stroke-width="1.5"/>
  <circle cx="56" cy="57" r="7" fill="${meta.stroke}"/>
  <text x="108" y="42" fill="${meta.stroke}" font-family="ui-monospace,monospace" font-size="11" font-weight="700" letter-spacing="1">${xmlEscape(meta.label.toUpperCase())} · +${params.xp} XP</text>
  <text x="108" y="68" fill="#f3f6ff" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="22" font-weight="700">${name}</text>
  <text x="108" y="90" fill="#a4b0c6" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="12">${desc}</text>
  <line x1="24" y1="122" x2="456" y2="122" stroke="#25324a"/>
  <text x="24" y="148" fill="#f3f6ff" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="13" font-weight="600">Earned by ${holder}</text>
  <text x="24" y="168" fill="#7e8aa3" font-family="ui-monospace,monospace" font-size="11">${date} · Verified by Tech Epitome</text>
  <text x="456" y="168" text-anchor="end" fill="#7e8aa3" font-family="ui-monospace,monospace" font-size="10">techepitome.in</text>
</svg>`;
}
