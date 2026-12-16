import "server-only";

import { prisma } from "@/lib/db";

/**
 * Which courses a learner follows. Reading stays open to everyone and needs
 * no enrolment; following a course puts it on the dashboard before, and
 * whether or not, any lesson is opened. Opening a lesson follows its course.
 */

/** False when the course is missing or unpublished. Safe to repeat. */
export async function enrollInCourse(
  userId: string,
  courseId: string
): Promise<boolean> {
  const course = await prisma.course.findFirst({
    where: { id: courseId, status: "PUBLISHED" },
    select: { id: true },
  });
  if (!course) return false;
  await prisma.courseEnrollment.createMany({
    data: [{ userId, courseId }],
    skipDuplicates: true,
  });
  return true;
}

/** Stops following. Progress, notes and quiz results are kept. */
export async function leaveCourse(userId: string, courseId: string): Promise<void> {
  await prisma.courseEnrollment.deleteMany({ where: { userId, courseId } });
}

export async function isEnrolled(userId: string, courseId: string): Promise<boolean> {
  const row = await prisma.courseEnrollment.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: { userId: true },
  });
  return row !== null;
}
