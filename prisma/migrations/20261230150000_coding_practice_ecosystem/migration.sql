-- Forward-only additive migration: Personal Problem Lists, Learn Study Plans,
-- and Company Interview Preparation Collections.
-- Independent from Campus `roadmaps` and `recruiter_companies`.
-- Enables Row-Level Security (default-deny for non-owner roles) on every table.

CREATE TYPE "CompanyVerificationKind" AS ENUM (
  'CURATED',
  'COMMUNITY_REPORTED',
  'VERIFIED'
);

CREATE TABLE "problem_lists" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "isPublic" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "problem_lists_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "problem_list_items" (
  "listId" TEXT NOT NULL,
  "problemId" TEXT NOT NULL,
  "position" INTEGER NOT NULL DEFAULT 0,
  "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "problem_list_items_pkey" PRIMARY KEY ("listId", "problemId")
);

CREATE TABLE "study_plans" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "level" "CourseLevel" NOT NULL DEFAULT 'BEGINNER',
  "estimatedHours" INTEGER,
  "prerequisites" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "study_plans_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "study_plan_items" (
  "planId" TEXT NOT NULL,
  "problemId" TEXT NOT NULL,
  "moduleTitle" TEXT NOT NULL,
  "moduleOrder" INTEGER NOT NULL DEFAULT 0,
  "position" INTEGER NOT NULL DEFAULT 0,

  CONSTRAINT "study_plan_items_pkey" PRIMARY KEY ("planId", "problemId")
);

CREATE TABLE "company_collections" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "verificationKind" "CompanyVerificationKind" NOT NULL DEFAULT 'CURATED',
  "sourceNote" TEXT,
  "status" "ContentStatus" NOT NULL DEFAULT 'PUBLISHED',
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "company_collections_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "company_collection_problems" (
  "companyId" TEXT NOT NULL,
  "problemId" TEXT NOT NULL,
  "note" TEXT,
  "position" INTEGER NOT NULL DEFAULT 0,

  CONSTRAINT "company_collection_problems_pkey" PRIMARY KEY ("companyId", "problemId")
);

-- Indexes & Foreign Keys
CREATE UNIQUE INDEX "problem_lists_slug_key" ON "problem_lists"("slug");
CREATE INDEX "problem_lists_userId_updatedAt_idx" ON "problem_lists"("userId", "updatedAt");
CREATE INDEX "problem_lists_isPublic_updatedAt_idx" ON "problem_lists"("isPublic", "updatedAt");
ALTER TABLE "problem_lists"
  ADD CONSTRAINT "problem_lists_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "problem_list_items_problemId_idx" ON "problem_list_items"("problemId");
ALTER TABLE "problem_list_items"
  ADD CONSTRAINT "problem_list_items_listId_fkey"
  FOREIGN KEY ("listId") REFERENCES "problem_lists"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "problem_list_items"
  ADD CONSTRAINT "problem_list_items_problemId_fkey"
  FOREIGN KEY ("problemId") REFERENCES "problems"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX "study_plans_slug_key" ON "study_plans"("slug");
CREATE INDEX "study_plans_status_sortOrder_idx" ON "study_plans"("status", "sortOrder");

CREATE INDEX "study_plan_items_problemId_idx" ON "study_plan_items"("problemId");
ALTER TABLE "study_plan_items"
  ADD CONSTRAINT "study_plan_items_planId_fkey"
  FOREIGN KEY ("planId") REFERENCES "study_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "study_plan_items"
  ADD CONSTRAINT "study_plan_items_problemId_fkey"
  FOREIGN KEY ("problemId") REFERENCES "problems"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX "company_collections_slug_key" ON "company_collections"("slug");
CREATE INDEX "company_collections_status_sortOrder_idx" ON "company_collections"("status", "sortOrder");

CREATE INDEX "company_collection_problems_problemId_idx" ON "company_collection_problems"("problemId");
ALTER TABLE "company_collection_problems"
  ADD CONSTRAINT "company_collection_problems_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "company_collections"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "company_collection_problems"
  ADD CONSTRAINT "company_collection_problems_problemId_fkey"
  FOREIGN KEY ("problemId") REFERENCES "problems"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row-Level Security (default-deny for non-owner roles)
ALTER TABLE "problem_lists" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "problem_list_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "study_plans" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "study_plan_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "company_collections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "company_collection_problems" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE
      "problem_lists", "problem_list_items",
      "study_plans", "study_plan_items",
      "company_collections", "company_collection_problems"
    FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE
      "problem_lists", "problem_list_items",
      "study_plans", "study_plan_items",
      "company_collections", "company_collection_problems"
    FROM authenticated;
  END IF;
END $$;
