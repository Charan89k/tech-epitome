-- Courses a learner has chosen to follow. Progress stays in
-- user_chapter_progress, so leaving a course loses nothing.
CREATE TABLE "course_enrollments" (
    "userId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_enrollments_pkey" PRIMARY KEY ("userId", "courseId")
);
CREATE INDEX "course_enrollments_courseId_idx" ON "course_enrollments"("courseId");
ALTER TABLE "course_enrollments" ADD CONSTRAINT "course_enrollments_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "course_enrollments" ADD CONSTRAINT "course_enrollments_courseId_fkey"
  FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The application connects as the owner, so it is unaffected. With no policy,
-- any other role, such as a data API, sees nothing.
ALTER TABLE "course_enrollments" ENABLE ROW LEVEL SECURITY;

-- Anyone who has already opened a course is following it.
INSERT INTO "course_enrollments" ("userId", "courseId", "createdAt")
SELECT p."userId", s."courseId", min(coalesce(p."startedAt", p."updatedAt"))
FROM "user_chapter_progress" p
JOIN "chapters" c ON c.id = p."chapterId"
JOIN "course_sections" s ON s.id = c."sectionId"
GROUP BY p."userId", s."courseId"
ON CONFLICT DO NOTHING;
