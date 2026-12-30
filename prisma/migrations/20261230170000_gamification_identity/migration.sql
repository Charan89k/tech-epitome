-- Forward-only additive migration: Gamification, XP Ledger, Rarity, Ranks, Quests & Badge Sharing.
-- Preserves all existing achievements, user unlocks, progress, and Campus isolation.

ALTER TYPE "AchievementKind" ADD VALUE IF NOT EXISTS 'LANGUAGES_USED';
ALTER TYPE "AchievementKind" ADD VALUE IF NOT EXISTS 'STUDY_PLAN_COMPLETED';
ALTER TYPE "AchievementKind" ADD VALUE IF NOT EXISTS 'CONTEST_PARTICIPATION';
ALTER TYPE "AchievementKind" ADD VALUE IF NOT EXISTS 'CONTEST_PODIUM';
ALTER TYPE "AchievementKind" ADD VALUE IF NOT EXISTS 'DAILY_CHALLENGE';
ALTER TYPE "AchievementKind" ADD VALUE IF NOT EXISTS 'SPECIAL';

ALTER TABLE "achievements"
  ADD COLUMN IF NOT EXISTS "category" TEXT NOT NULL DEFAULT 'CODING',
  ADD COLUMN IF NOT EXISTS "rarity" TEXT NOT NULL DEFAULT 'COMMON',
  ADD COLUMN IF NOT EXISTS "titleReward" TEXT,
  ADD COLUMN IF NOT EXISTS "isSecret" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "isCampusOnly" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "limitedStart" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "limitedEnd" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "active" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS "achievements_category_rarity_idx"
  ON "achievements"("category", "rarity");

ALTER TABLE "user_achievements"
  ADD COLUMN IF NOT EXISTS "featured" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "shareSlug" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "user_achievements_shareSlug_key"
  ON "user_achievements"("shareSlug");

CREATE TABLE IF NOT EXISTS "xp_ledger" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "sourceKey" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "label" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "xp_ledger_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "xp_ledger_sourceKey_key" ON "xp_ledger"("sourceKey");
CREATE INDEX IF NOT EXISTS "xp_ledger_userId_createdAt_idx" ON "xp_ledger"("userId", "createdAt");
ALTER TABLE "xp_ledger"
  ADD CONSTRAINT "xp_ledger_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "quest_templates" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "cadence" TEXT NOT NULL,
  "metric" TEXT NOT NULL,
  "target" INTEGER NOT NULL,
  "xpReward" INTEGER NOT NULL DEFAULT 25,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "quest_templates_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "quest_templates_slug_key" ON "quest_templates"("slug");
CREATE INDEX IF NOT EXISTS "quest_templates_cadence_active_sortOrder_idx"
  ON "quest_templates"("cadence", "active", "sortOrder");

CREATE TABLE IF NOT EXISTS "user_quest_completions" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "questSlug" TEXT NOT NULL,
  "periodKey" TEXT NOT NULL,
  "xpAwarded" INTEGER NOT NULL,
  "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "user_quest_completions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "user_quest_completions_userId_questSlug_periodKey_key"
  ON "user_quest_completions"("userId", "questSlug", "periodKey");
CREATE INDEX IF NOT EXISTS "user_quest_completions_userId_completedAt_idx"
  ON "user_quest_completions"("userId", "completedAt");
ALTER TABLE "user_quest_completions"
  ADD CONSTRAINT "user_quest_completions_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row-Level Security (default-deny for non-owner roles)
ALTER TABLE "xp_ledger" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "quest_templates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_quest_completions" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "xp_ledger", "quest_templates", "user_quest_completions" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "xp_ledger", "quest_templates", "user_quest_completions" FROM authenticated;
  END IF;
END $$;

-- Seed quest templates
INSERT INTO "quest_templates" ("id", "slug", "title", "description", "cadence", "metric", "target", "xpReward", "sortOrder") VALUES
  ('q_daily_solve_1', 'daily-solve-1', 'Daily Warm-up', 'Solve 1 coding problem today.', 'DAILY', 'PROBLEMS_SOLVED', 1, 20, 10),
  ('q_daily_study_1', 'daily-study-1', 'Consistent Learner', 'Complete learning activity today.', 'DAILY', 'STUDY_DAYS', 1, 15, 20),
  ('q_weekly_solve_10', 'weekly-solve-10', 'Weekly Sprint', 'Solve 10 problems this week.', 'WEEKLY', 'PROBLEMS_SOLVED', 10, 75, 30),
  ('q_weekly_streak_5', 'weekly-streak-5', 'Five-Day Rhythm', 'Study on 5 days this week.', 'WEEKLY', 'STUDY_DAYS', 5, 60, 40),
  ('q_weekly_chapter_1', 'weekly-chapter-1', 'Deep Reading', 'Complete 1 chapter this week.', 'WEEKLY', 'CHAPTERS_DONE', 1, 40, 50),
  ('q_monthly_solve_50', 'monthly-solve-50', 'Monthly Milestone', 'Solve 50 problems this month.', 'MONTHLY', 'PROBLEMS_SOLVED', 50, 200, 60),
  ('q_monthly_contest_1', 'monthly-contest-1', 'Arena Entry', 'Participate in 1 contest this month.', 'MONTHLY', 'CONTESTS', 1, 75, 70)
ON CONFLICT ("slug") DO NOTHING;
