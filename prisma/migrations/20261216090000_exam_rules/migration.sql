-- Optional exam rules. The defaults leave every existing exam as it was.
ALTER TABLE "assessments"
  ADD COLUMN "negativeMarkPercent" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "shuffleQuestions" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "shuffleOptions" BOOLEAN NOT NULL DEFAULT false,
  ADD CONSTRAINT "assessments_negative_mark_range"
    CHECK ("negativeMarkPercent" BETWEEN 0 AND 100);
