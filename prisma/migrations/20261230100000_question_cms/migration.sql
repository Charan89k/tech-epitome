-- Forward-only additive migration: Centralised Question CMS.
-- Preserves all existing Problem, AptitudeQuestion, QuestionBank, BankQuestion,
-- Assessment, AssessmentVersion, and student records.
-- Enables Row-Level Security (default-deny for non-owner roles) on every new table.

-- CreateEnum
CREATE TYPE "CmsQuestionType" AS ENUM (
    'MCQ_SINGLE',
    'MCQ_MULTI',
    'CODING',
    'APTITUDE',
    'TRUE_FALSE',
    'FILL_BLANK',
    'MATCH_FOLLOWING',
    'SHORT_ANSWER',
    'LONG_ANSWER',
    'SQL',
    'OUTPUT_PREDICTION',
    'CODE_DEBUGGING',
    'SCENARIO'
);

-- CreateEnum
CREATE TYPE "CmsQuestionStatus" AS ENUM (
    'DRAFT',
    'IN_REVIEW',
    'APPROVED',
    'PUBLISHED',
    'SCHEDULED',
    'ARCHIVED',
    'REJECTED'
);

-- CreateEnum
CREATE TYPE "ContentDestination" AS ENUM (
    'LEARN_FREE',
    'LEARN_PAID',
    'CAMPUS_GLOBAL',
    'CAMPUS_INSTITUTION',
    'PRIVATE_DRAFT'
);

-- CreateEnum
CREATE TYPE "CmsImportStatus" AS ENUM (
    'PENDING',
    'VALIDATING',
    'COMPLETED',
    'PARTIAL',
    'FAILED'
);

-- CreateTable
CREATE TABLE "cms_subjects" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cms_subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cms_topics" (
    "id" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "parentId" TEXT,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cms_topics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cms_questions" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "type" "CmsQuestionType" NOT NULL,
    "title" TEXT NOT NULL,
    "difficulty" "Difficulty" NOT NULL DEFAULT 'MEDIUM',
    "status" "CmsQuestionStatus" NOT NULL DEFAULT 'DRAFT',
    "destinations" "ContentDestination"[] DEFAULT ARRAY['PRIVATE_DRAFT']::"ContentDestination"[],
    "institutionId" TEXT,
    "subjectId" TEXT,
    "topicId" TEXT,
    "subtopicId" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "marks" INTEGER NOT NULL DEFAULT 1,
    "negativeMarks" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "timeLimitSeconds" INTEGER,
    "scheduledFor" TIMESTAMP(3),
    "currentVersion" INTEGER NOT NULL DEFAULT 1,
    "publishedVersion" INTEGER,
    "linkedProblemId" TEXT,
    "source" TEXT NOT NULL DEFAULT 'Original',
    "completenessScore" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "updatedById" TEXT,
    "reviewedById" TEXT,
    "publishedById" TEXT,
    "publishedAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cms_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cms_question_versions" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "statement" TEXT NOT NULL,
    "codeSnippet" TEXT,
    "assets" JSONB NOT NULL DEFAULT '[]',
    "payload" JSONB NOT NULL DEFAULT '{}',
    "answerKey" JSONB NOT NULL DEFAULT '{}',
    "explanation" TEXT,
    "completenessScore" INTEGER NOT NULL DEFAULT 0,
    "changeNote" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cms_question_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cms_question_test_cases" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "input" TEXT NOT NULL,
    "expectedOutput" TEXT NOT NULL,
    "isHidden" BOOLEAN NOT NULL DEFAULT false,
    "weight" INTEGER NOT NULL DEFAULT 1,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cms_question_test_cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cms_question_collections" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "coverImageUrl" TEXT,
    "destinations" "ContentDestination"[] DEFAULT ARRAY['PRIVATE_DRAFT']::"ContentDestination"[],
    "institutionId" TEXT,
    "status" "CmsQuestionStatus" NOT NULL DEFAULT 'DRAFT',
    "isDynamic" BOOLEAN NOT NULL DEFAULT false,
    "filterRule" JSONB,
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cms_question_collections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cms_collection_items" (
    "collectionId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "addedById" TEXT,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cms_collection_items_pkey" PRIMARY KEY ("collectionId","questionId")
);

-- CreateTable
CREATE TABLE "cms_import_jobs" (
    "id" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "status" "CmsImportStatus" NOT NULL DEFAULT 'PENDING',
    "institutionId" TEXT,
    "totalRows" INTEGER NOT NULL DEFAULT 0,
    "successCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "duplicateCount" INTEGER NOT NULL DEFAULT 0,
    "warnings" JSONB NOT NULL DEFAULT '[]',
    "errors" JSONB NOT NULL DEFAULT '[]',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "cms_import_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cms_subjects_slug_key" ON "cms_subjects"("slug");
CREATE INDEX "cms_subjects_active_sortOrder_idx" ON "cms_subjects"("active", "sortOrder");

CREATE UNIQUE INDEX "cms_topics_subjectId_slug_key" ON "cms_topics"("subjectId", "slug");
CREATE INDEX "cms_topics_subjectId_active_sortOrder_idx" ON "cms_topics"("subjectId", "active", "sortOrder");
CREATE INDEX "cms_topics_parentId_idx" ON "cms_topics"("parentId");

CREATE UNIQUE INDEX "cms_questions_code_key" ON "cms_questions"("code");
CREATE UNIQUE INDEX "cms_questions_slug_key" ON "cms_questions"("slug");
CREATE INDEX "cms_questions_status_type_idx" ON "cms_questions"("status", "type");
CREATE INDEX "cms_questions_difficulty_status_idx" ON "cms_questions"("difficulty", "status");
CREATE INDEX "cms_questions_institutionId_status_idx" ON "cms_questions"("institutionId", "status");
CREATE INDEX "cms_questions_subjectId_topicId_idx" ON "cms_questions"("subjectId", "topicId");
CREATE INDEX "cms_questions_updatedAt_idx" ON "cms_questions"("updatedAt");
CREATE INDEX "cms_questions_destinations_idx" ON "cms_questions" USING GIN ("destinations");

CREATE UNIQUE INDEX "cms_question_versions_questionId_version_key" ON "cms_question_versions"("questionId", "version");
CREATE INDEX "cms_question_versions_questionId_createdAt_idx" ON "cms_question_versions"("questionId", "createdAt");

CREATE INDEX "cms_question_test_cases_questionId_version_isHidden_sortOrder_idx" ON "cms_question_test_cases"("questionId", "version", "isHidden", "sortOrder");

CREATE UNIQUE INDEX "cms_question_collections_slug_key" ON "cms_question_collections"("slug");
CREATE INDEX "cms_question_collections_status_idx" ON "cms_question_collections"("status");
CREATE INDEX "cms_question_collections_institutionId_status_idx" ON "cms_question_collections"("institutionId", "status");

CREATE INDEX "cms_collection_items_questionId_idx" ON "cms_collection_items"("questionId");

CREATE INDEX "cms_import_jobs_createdAt_idx" ON "cms_import_jobs"("createdAt");
CREATE INDEX "cms_import_jobs_institutionId_createdAt_idx" ON "cms_import_jobs"("institutionId", "createdAt");

-- AddForeignKey
ALTER TABLE "cms_topics" ADD CONSTRAINT "cms_topics_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "cms_subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cms_topics" ADD CONSTRAINT "cms_topics_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "cms_topics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "cms_questions" ADD CONSTRAINT "cms_questions_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "cms_subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cms_questions" ADD CONSTRAINT "cms_questions_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "cms_topics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cms_questions" ADD CONSTRAINT "cms_questions_subtopicId_fkey" FOREIGN KEY ("subtopicId") REFERENCES "cms_topics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "cms_question_versions" ADD CONSTRAINT "cms_question_versions_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "cms_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cms_question_test_cases" ADD CONSTRAINT "cms_question_test_cases_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "cms_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "cms_collection_items" ADD CONSTRAINT "cms_collection_items_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "cms_question_collections"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cms_collection_items" ADD CONSTRAINT "cms_collection_items_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "cms_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row-Level Security (default-deny for non-owner roles)
ALTER TABLE "cms_subjects" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cms_topics" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cms_questions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cms_question_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cms_question_test_cases" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cms_question_collections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cms_collection_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cms_import_jobs" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE
      "cms_subjects", "cms_topics", "cms_questions", "cms_question_versions",
      "cms_question_test_cases", "cms_question_collections", "cms_collection_items",
      "cms_import_jobs"
    FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE
      "cms_subjects", "cms_topics", "cms_questions", "cms_question_versions",
      "cms_question_test_cases", "cms_question_collections", "cms_collection_items",
      "cms_import_jobs"
    FROM authenticated;
  END IF;
END $$;

-- Seed baseline extensible taxonomy (no fake questions or demo metrics)
INSERT INTO "cms_subjects" ("id", "slug", "name", "description", "sortOrder", "updatedAt") VALUES
  ('cms_subj_prog', 'programming', 'Programming', 'Languages, OOP, concurrency and software fundamentals', 10, CURRENT_TIMESTAMP),
  ('cms_subj_dsa', 'dsa', 'Data Structures & Algorithms', 'Core data structures, patterns and algorithmic problem solving', 20, CURRENT_TIMESTAMP),
  ('cms_subj_apt', 'aptitude', 'Aptitude', 'Quantitative, logical, verbal and data interpretation reasoning', 30, CURRENT_TIMESTAMP),
  ('cms_subj_db', 'databases', 'Database Systems', 'SQL, relational design, normalisation, indexing and transactions', 40, CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "cms_topics" ("id", "subjectId", "slug", "name", "sortOrder", "updatedAt") VALUES
  ('cms_top_java', 'cms_subj_prog', 'java', 'Java', 10, CURRENT_TIMESTAMP),
  ('cms_top_cpp', 'cms_subj_prog', 'cpp', 'C++', 20, CURRENT_TIMESTAMP),
  ('cms_top_py', 'cms_subj_prog', 'python', 'Python', 30, CURRENT_TIMESTAMP),
  ('cms_top_rust', 'cms_subj_prog', 'rust', 'Rust', 40, CURRENT_TIMESTAMP),
  ('cms_top_arrays', 'cms_subj_dsa', 'arrays', 'Arrays', 10, CURRENT_TIMESTAMP),
  ('cms_top_strings', 'cms_subj_dsa', 'strings', 'Strings', 20, CURRENT_TIMESTAMP),
  ('cms_top_trees', 'cms_subj_dsa', 'trees', 'Trees', 30, CURRENT_TIMESTAMP),
  ('cms_top_graphs', 'cms_subj_dsa', 'graphs', 'Graphs', 40, CURRENT_TIMESTAMP),
  ('cms_top_dp', 'cms_subj_dsa', 'dynamic-programming', 'Dynamic Programming', 50, CURRENT_TIMESTAMP),
  ('cms_top_quant', 'cms_subj_apt', 'quantitative', 'Quantitative Aptitude', 10, CURRENT_TIMESTAMP),
  ('cms_top_logic', 'cms_subj_apt', 'logical-reasoning', 'Logical Reasoning', 20, CURRENT_TIMESTAMP),
  ('cms_top_verbal', 'cms_subj_apt', 'verbal-ability', 'Verbal Ability', 30, CURRENT_TIMESTAMP),
  ('cms_top_sql', 'cms_subj_db', 'sql', 'SQL', 10, CURRENT_TIMESTAMP),
  ('cms_top_norm', 'cms_subj_db', 'normalisation', 'Normalisation', 20, CURRENT_TIMESTAMP),
  ('cms_top_tx', 'cms_subj_db', 'transactions', 'Transactions', 30, CURRENT_TIMESTAMP),
  ('cms_top_idx', 'cms_subj_db', 'indexing', 'Indexing', 40, CURRENT_TIMESTAMP)
ON CONFLICT ("subjectId", "slug") DO NOTHING;
