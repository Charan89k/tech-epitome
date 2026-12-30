import "server-only";

import type {
  CompanyVerificationKind,
  ContentStatus,
  Difficulty,
  ProblemStatus,
} from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import {
  computeDifficultyBreakdown,
  computeProgressStats,
  computeTopicBreakdown,
  slugifyPracticeTitle,
} from "@/lib/practice/metrics";

export type CompanySummary = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  verificationKind: CompanyVerificationKind;
  sourceNote: string | null;
  difficulty: ReturnType<typeof computeDifficultyBreakdown>;
  progress: ReturnType<typeof computeProgressStats>;
};

export type CompanyDetail = CompanySummary & {
  topics: ReturnType<typeof computeTopicBreakdown>;
  problems: {
    id: string;
    number: number;
    slug: string;
    title: string;
    difficulty: Difficulty;
    status: ProblemStatus;
    note: string | null;
    patterns: { slug: string; name: string }[];
    topics: { slug: string; name: string }[];
  }[];
};

export async function listPublishedCompanies(
  userId?: string
): Promise<CompanySummary[]> {
  const companies = await prisma.companyCollection.findMany({
    where: { status: "PUBLISHED" },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { problems: { select: { problemId: true } } },
  });

  const problemIds = [
    ...new Set(companies.flatMap((c) => c.problems.map((p) => p.problemId))),
  ];
  const [problems, progressRows] = await Promise.all([
    problemIds.length > 0
      ? prisma.problem.findMany({
          where: { id: { in: problemIds }, status: "PUBLISHED" },
          select: { id: true, difficulty: true },
        })
      : Promise.resolve([]),
    userId && problemIds.length > 0
      ? prisma.userProblemProgress.findMany({
          where: { userId, problemId: { in: problemIds } },
          select: { problemId: true, status: true },
        })
      : Promise.resolve([]),
  ]);

  const diffById = new Map(problems.map((p) => [p.id, p.difficulty]));
  const progressMap = new Map(progressRows.map((r) => [r.problemId, r.status]));

  return companies.map((company) => {
    const valid = company.problems.filter((cp) => diffById.has(cp.problemId));
    return {
      id: company.id,
      slug: company.slug,
      name: company.name,
      description: company.description,
      verificationKind: company.verificationKind,
      sourceNote: company.sourceNote,
      difficulty: computeDifficultyBreakdown(
        valid.map((cp) => ({ difficulty: diffById.get(cp.problemId)! }))
      ),
      progress: computeProgressStats(
        valid.map((cp) => ({
          status: progressMap.get(cp.problemId) ?? ("NOT_STARTED" as ProblemStatus),
        }))
      ),
    };
  });
}

export async function getCompanyBySlug(
  slug: string,
  userId?: string
): Promise<CompanyDetail | null> {
  const company = await prisma.companyCollection.findUnique({
    where: { slug },
    include: { problems: { orderBy: { position: "asc" } } },
  });
  if (!company || company.status !== "PUBLISHED") return null;

  const problemIds = company.problems.map((p) => p.problemId);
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
            topics: {
              select: { topic: { select: { slug: true, name: true } } },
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

  const rows = company.problems
    .map((cp) => {
      const p = byId.get(cp.problemId);
      if (!p) return null;
      return {
        id: p.id,
        number: p.number,
        slug: p.slug,
        title: p.title,
        difficulty: p.difficulty,
        status: progressMap.get(p.id) ?? ("NOT_STARTED" as ProblemStatus),
        note: cp.note,
        patterns: p.patterns.map((r) => r.pattern),
        topics: p.topics.map((r) => r.topic),
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  return {
    id: company.id,
    slug: company.slug,
    name: company.name,
    description: company.description,
    verificationKind: company.verificationKind,
    sourceNote: company.sourceNote,
    difficulty: computeDifficultyBreakdown(rows),
    progress: computeProgressStats(rows),
    topics: computeTopicBreakdown(rows),
    problems: rows,
  };
}

// --- Admin CMS helpers -----------------------------------------------------

export async function adminListCompanies() {
  return prisma.companyCollection.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { problems: true } } },
  });
}

export async function adminCreateCompany(input: {
  name: string;
  description?: string | null;
  verificationKind?: CompanyVerificationKind;
  sourceNote?: string | null;
  status?: ContentStatus;
}) {
  const name = input.name.trim();
  const baseSlug = slugifyPracticeTitle(name);
  const existing = await prisma.companyCollection.findUnique({
    where: { slug: baseSlug },
  });
  const slug = existing ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

  return prisma.companyCollection.create({
    data: {
      slug,
      name,
      description: input.description?.trim() || null,
      verificationKind: input.verificationKind ?? "CURATED",
      sourceNote: input.sourceNote?.trim() || null,
      status: input.status ?? "PUBLISHED",
    },
  });
}

export async function adminAddCompanyProblem(input: {
  companyId: string;
  problemNumberOrSlug: string;
  note?: string | null;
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

  const count = await prisma.companyCollectionProblem.count({
    where: { companyId: input.companyId },
  });
  await prisma.companyCollectionProblem.upsert({
    where: {
      companyId_problemId: { companyId: input.companyId, problemId: problem.id },
    },
    create: {
      companyId: input.companyId,
      problemId: problem.id,
      note: input.note?.trim() || null,
      position: count,
    },
    update: { note: input.note?.trim() || null },
  });
}

export async function adminDeleteCompany(id: string) {
  return prisma.companyCollection.delete({ where: { id } });
}
