import "server-only";

import type {
  ContentStatus,
  CourseLevel,
  Difficulty,
  ProblemStatus,
} from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import {
  computeDifficultyBreakdown,
  computeProgressStats,
  slugifyPracticeTitle,
} from "@/lib/practice/metrics";

export type StudyPlanSummary = {
  id: string;
  slug: string;
  title: string;
  description: string;
  level: CourseLevel;
  estimatedHours: number | null;
  prerequisites: string[];
  status: ContentStatus;
  moduleCount: number;
  problemCount: number;
  solvedCount: number;
  percent: number;
};

export type StudyPlanDetail = StudyPlanSummary & {
  progress: { solved: number; attempted: number; total: number; percent: number };
  difficulty: ReturnType<typeof computeDifficultyBreakdown>;
  modules: {
    title: string;
    order: number;
    solved: number;
    total: number;
    problems: {
      id: string;
      number: number;
      slug: string;
      title: string;
      difficulty: Difficulty;
      status: ProblemStatus;
      patterns: { slug: string; name: string }[];
    }[];
  }[];
};

export async function listPublishedStudyPlans(
  userId?: string
): Promise<StudyPlanSummary[]> {
  const plans = await prisma.studyPlan.findMany({
    where: { status: "PUBLISHED" },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: { items: true },
  });

  const problemIds = [...new Set(plans.flatMap((p) => p.items.map((i) => i.problemId)))];
  const progressRows =
    userId && problemIds.length > 0
      ? await prisma.userProblemProgress.findMany({
          where: { userId, problemId: { in: problemIds } },
          select: { problemId: true, status: true },
        })
      : [];
  const progressMap = new Map(progressRows.map((r) => [r.problemId, r.status]));

  return plans.map((plan) => {
    const modules = new Set(plan.items.map((i) => i.moduleTitle));
    const stats = computeProgressStats(
      plan.items.map((i) => ({
        status: progressMap.get(i.problemId) ?? ("NOT_STARTED" as ProblemStatus),
      }))
    );
    return {
      id: plan.id,
      slug: plan.slug,
      title: plan.title,
      description: plan.description,
      level: plan.level,
      estimatedHours: plan.estimatedHours,
      prerequisites: plan.prerequisites,
      status: plan.status,
      moduleCount: modules.size,
      problemCount: stats.total,
      solvedCount: stats.solved,
      percent: stats.percent,
    };
  });
}

export async function getStudyPlanBySlug(
  slug: string,
  userId?: string
): Promise<StudyPlanDetail | null> {
  const plan = await prisma.studyPlan.findUnique({
    where: { slug },
    include: { items: { orderBy: [{ moduleOrder: "asc" }, { position: "asc" }] } },
  });
  if (!plan || plan.status !== "PUBLISHED") return null;

  const problemIds = plan.items.map((i) => i.problemId);
  const [problems, progressRows] = await Promise.all([
    problemIds.length > 0
      ? prisma.problem.findMany({
          where: { id: { in: problemIds }, status: "PUBLISHED" },
          select: {
            id: true,
            number: true,
            slug: true,
            title: true,
            difficulty: true,
            patterns: {
              select: { pattern: { select: { slug: true, name: true } } },
            },
          },
        })
      : Promise.resolve([]),
    userId && problemIds.length > 0
      ? prisma.userProblemProgress.findMany({
          where: { userId, problemId: { in: problemIds } },
          select: { problemId: true, status: true },
        })
      : Promise.resolve([]),
  ]);

  const byId = new Map(problems.map((p) => [p.id, p]));
  const progressMap = new Map(progressRows.map((r) => [r.problemId, r.status]));

  const moduleMap = new Map<
    string,
    {
      title: string;
      order: number;
      problems: StudyPlanDetail["modules"][number]["problems"];
    }
  >();

  for (const item of plan.items) {
    const p = byId.get(item.problemId);
    if (!p) continue;
    const entry = {
      id: p.id,
      number: p.number,
      slug: p.slug,
      title: p.title,
      difficulty: p.difficulty,
      status: progressMap.get(p.id) ?? ("NOT_STARTED" as ProblemStatus),
      patterns: p.patterns.map((row) => row.pattern),
    };
    const existing = moduleMap.get(item.moduleTitle);
    if (existing) existing.problems.push(entry);
    else {
      moduleMap.set(item.moduleTitle, {
        title: item.moduleTitle,
        order: item.moduleOrder,
        problems: [entry],
      });
    }
  }

  const modules = [...moduleMap.values()]
    .sort((a, b) => a.order - b.order)
    .map((mod) => ({
      ...mod,
      solved: mod.problems.filter((p) => p.status === "SOLVED").length,
      total: mod.problems.length,
    }));

  const flat = modules.flatMap((m) => m.problems);
  const progress = computeProgressStats(flat);

  return {
    id: plan.id,
    slug: plan.slug,
    title: plan.title,
    description: plan.description,
    level: plan.level,
    estimatedHours: plan.estimatedHours,
    prerequisites: plan.prerequisites,
    status: plan.status,
    moduleCount: modules.length,
    problemCount: progress.total,
    solvedCount: progress.solved,
    percent: progress.percent,
    progress,
    difficulty: computeDifficultyBreakdown(flat),
    modules,
  };
}

// --- Admin CMS helpers -----------------------------------------------------

export async function adminListStudyPlans() {
  return prisma.studyPlan.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    include: { _count: { select: { items: true } } },
  });
}

export async function adminCreateStudyPlan(input: {
  title: string;
  description: string;
  level: CourseLevel;
  estimatedHours?: number | null;
  prerequisites?: string[];
  status?: ContentStatus;
}) {
  const title = input.title.trim();
  const baseSlug = slugifyPracticeTitle(title);
  const existing = await prisma.studyPlan.findUnique({ where: { slug: baseSlug } });
  const slug = existing ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

  return prisma.studyPlan.create({
    data: {
      slug,
      title,
      description: input.description.trim(),
      level: input.level,
      estimatedHours: input.estimatedHours ?? null,
      prerequisites: (input.prerequisites ?? []).map((s) => s.trim()).filter(Boolean),
      status: input.status ?? "PUBLISHED",
    },
  });
}

export async function adminAddStudyPlanItem(input: {
  planId: string;
  problemNumberOrSlug: string;
  moduleTitle: string;
  moduleOrder?: number;
}) {
  const raw = input.problemNumberOrSlug.trim();
  const asNum = Number.parseInt(raw, 10);
  const problem = await prisma.problem.findFirst({
    where: Number.isFinite(asNum) && String(asNum) === raw
      ? { number: asNum }
      : { slug: raw },
    select: { id: true },
  });
  if (!problem) throw new Error(`Problem "${raw}" not found.`);

  const count = await prisma.studyPlanItem.count({ where: { planId: input.planId } });
  await prisma.studyPlanItem.upsert({
    where: { planId_problemId: { planId: input.planId, problemId: problem.id } },
    create: {
      planId: input.planId,
      problemId: problem.id,
      moduleTitle: input.moduleTitle.trim() || "Core Problems",
      moduleOrder: input.moduleOrder ?? 0,
      position: count,
    },
    update: {
      moduleTitle: input.moduleTitle.trim() || "Core Problems",
      moduleOrder: input.moduleOrder ?? 0,
    },
  });
}

export async function adminToggleStudyPlanStatus(id: string, status: ContentStatus) {
  return prisma.studyPlan.update({ where: { id }, data: { status } });
}

export async function adminDeleteStudyPlan(id: string) {
  return prisma.studyPlan.delete({ where: { id } });
}
