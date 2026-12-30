-- Forward-only additive migration: EpiBits (EB) Virtual Currency, Immutable
-- Transaction Ledger, Configurable Reward/Hint Costs, Timezone & Hint Purchases.

ALTER TABLE "profiles"
  ADD COLUMN IF NOT EXISTS "epibitsBalance" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "timezone" TEXT NOT NULL DEFAULT 'UTC';

CREATE TABLE IF NOT EXISTS "epibit_transactions" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "sourceKey" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "balanceAfter" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "epibit_transactions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "epibit_transactions_sourceKey_key"
  ON "epibit_transactions"("sourceKey");
CREATE INDEX IF NOT EXISTS "epibit_transactions_userId_createdAt_idx"
  ON "epibit_transactions"("userId", "createdAt");
ALTER TABLE "epibit_transactions"
  ADD CONSTRAINT "epibit_transactions_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "epibit_reward_configs" (
  "id" TEXT NOT NULL DEFAULT 'default',
  "solveReward" INTEGER NOT NULL DEFAULT 1,
  "dailyChallengeBonus" INTEGER NOT NULL DEFAULT 3,
  "weeklyQuestBonus" INTEGER NOT NULL DEFAULT 5,
  "hint1Cost" INTEGER NOT NULL DEFAULT 2,
  "hint2Cost" INTEGER NOT NULL DEFAULT 4,
  "hint3Cost" INTEGER NOT NULL DEFAULT 6,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "epibit_reward_configs_pkey" PRIMARY KEY ("id")
);

INSERT INTO "epibit_reward_configs" ("id", "solveReward", "dailyChallengeBonus", "weeklyQuestBonus", "hint1Cost", "hint2Cost", "hint3Cost")
VALUES ('default', 1, 3, 5, 2, 4, 6)
ON CONFLICT ("id") DO NOTHING;

CREATE TABLE IF NOT EXISTS "user_hint_purchases" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "problemId" TEXT NOT NULL,
  "hintOrder" INTEGER NOT NULL,
  "costEb" INTEGER NOT NULL,
  "purchasedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "user_hint_purchases_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "user_hint_purchases_userId_problemId_hintOrder_key"
  ON "user_hint_purchases"("userId", "problemId", "hintOrder");
CREATE INDEX IF NOT EXISTS "user_hint_purchases_userId_problemId_idx"
  ON "user_hint_purchases"("userId", "problemId");
ALTER TABLE "user_hint_purchases"
  ADD CONSTRAINT "user_hint_purchases_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_hint_purchases"
  ADD CONSTRAINT "user_hint_purchases_problemId_fkey"
  FOREIGN KEY ("problemId") REFERENCES "problems"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Ensure balance can never drop below zero at the database layer.
ALTER TABLE "profiles"
  ADD CONSTRAINT "profiles_epibitsBalance_nonneg" CHECK ("epibitsBalance" >= 0);

-- Row-Level Security (default-deny for non-owner roles)
ALTER TABLE "epibit_transactions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "epibit_reward_configs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_hint_purchases" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "epibit_transactions", "epibit_reward_configs", "user_hint_purchases" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "epibit_transactions", "epibit_reward_configs", "user_hint_purchases" FROM authenticated;
  END IF;
END $$;
