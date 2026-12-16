import "server-only";

import { hardClose } from "@/lib/campus/rules";
import { prisma } from "@/lib/db";

/**
 * Whether a problem's solutions must stay hidden right now, because the
 * problem is being scored in a live contest or an open college exam.
 *
 * The hold applies to everyone, signed in or not. Holding it back only from
 * entrants and students would be no hold at all: they could sign out.
 *
 * Exams are read as the database owner, across colleges. Only a yes or no
 * leaves this function, never which contest or exam is the reason.
 */
export async function isSolutionHeld(
  problem: { id: string; slug: string },
  now = new Date()
): Promise<boolean> {
  const contest = await prisma.contestProblem.findFirst({
    where: {
      problemId: problem.id,
      contest: { startsAt: { lte: now }, endsAt: { gte: now } },
    },
    select: { contestId: true },
  });
  if (contest) return true;

  const exams = await prisma.assessment.findMany({
    where: {
      status: "PUBLISHED",
      currentVersionId: { not: null },
      AND: [
        { OR: [{ opensAt: null }, { opensAt: { lte: now } }] },
        { OR: [{ closesAt: { gt: now } }, { lateUntil: { gt: now } }] },
      ],
    },
    select: { currentVersionId: true, closesAt: true, lateUntil: true },
  });
  const versionIds = exams
    .filter((exam) => hardClose(exam) > now)
    .flatMap((exam) => exam.currentVersionId ?? []);
  if (versionIds.length === 0) return false;

  // The frozen paper names its coding problems by slug.
  const paper = await prisma.assessmentVersion.findFirst({
    where: {
      id: { in: versionIds },
      questions: { array_contains: [{ problem: { slug: problem.slug } }] },
    },
    select: { id: true },
  });
  return paper !== null;
}
