import "server-only";

import { randomBytes } from "node:crypto";

import type { Difficulty, ProblemStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import {
  computeProgressStats,
  moveItemId,
  slugifyPracticeTitle,
} from "@/lib/practice/metrics";

export type ProblemListSummary = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  isPublic: boolean;
  ownerId: string;
  ownerName: string | null;
  itemCount: number;
  solvedCount: number;
  percent: number;
  updatedAt: Date;
};

export type ProblemListDetail = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  isPublic: boolean;
  ownerId: string;
  ownerName: string | null;
  isOwner: boolean;
  progress: { solved: number; attempted: number; total: number; percent: number };
  items: {
    problemId: string;
    position: number;
    number: number;
    slug: string;
    title: string;
    difficulty: Difficulty;
    status: ProblemStatus;
    patterns: { slug: string; name: string }[];
  }[];
};

function makeUniqueSlug(title: string): string {
  const base = slugifyPracticeTitle(title);
  const suffix = randomBytes(3).toString("hex");
  return `${base}-${suffix}`;
}

async function resolveProgressMap(
  userId: string | undefined,
  problemIds: string[]
): Promise<Map<string, ProblemStatus>> {
  if (!userId || problemIds.length === 0) return new Map();
  const rows = await prisma.userProblemProgress.findMany({
    where: { userId, problemId: { in: problemIds } },
    select: { problemId: true, status: true },
  });
  return new Map(rows.map((r) => [r.problemId, r.status]));
}

async function resolveOwnerNames(ownerIds: string[]): Promise<Map<string, string | null>> {
  const unique = [...new Set(ownerIds)];
  if (unique.length === 0) return new Map();
  const rows = await prisma.user.findMany({
    where: { id: { in: unique } },
    select: { id: true, name: true },
  });
  return new Map(rows.map((r) => [r.id, r.name]));
}

export async function listUserProblemLists(
  userId: string
): Promise<ProblemListSummary[]> {
  const lists = await prisma.problemList.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    include: { items: { select: { problemId: true } } },
  });

  const allIds = [...new Set(lists.flatMap((l) => l.items.map((i) => i.problemId)))];
  const progressMap = await resolveProgressMap(userId, allIds);
  const ownerNames = await resolveOwnerNames([userId]);

  return lists.map((list) => {
    const statuses = list.items.map((item) => ({
      status: progressMap.get(item.problemId) ?? ("NOT_STARTED" as ProblemStatus),
    }));
    const stats = computeProgressStats(statuses);
    return {
      id: list.id,
      slug: list.slug,
      title: list.title,
      description: list.description,
      isPublic: list.isPublic,
      ownerId: list.userId,
      ownerName: ownerNames.get(list.userId) ?? null,
      itemCount: stats.total,
      solvedCount: stats.solved,
      percent: stats.percent,
      updatedAt: list.updatedAt,
    };
  });
}

export async function listPublicProblemLists(
  viewerUserId?: string,
  limit = 24
): Promise<ProblemListSummary[]> {
  const lists = await prisma.problemList.findMany({
    where: { isPublic: true },
    orderBy: { updatedAt: "desc" },
    take: limit,
    include: { items: { select: { problemId: true } } },
  });

  const allIds = [...new Set(lists.flatMap((l) => l.items.map((i) => i.problemId)))];
  const [progressMap, ownerNames] = await Promise.all([
    resolveProgressMap(viewerUserId, allIds),
    resolveOwnerNames(lists.map((l) => l.userId)),
  ]);

  return lists.map((list) => {
    const statuses = list.items.map((item) => ({
      status: progressMap.get(item.problemId) ?? ("NOT_STARTED" as ProblemStatus),
    }));
    const stats = computeProgressStats(statuses);
    return {
      id: list.id,
      slug: list.slug,
      title: list.title,
      description: list.description,
      isPublic: list.isPublic,
      ownerId: list.userId,
      ownerName: ownerNames.get(list.userId) ?? null,
      itemCount: stats.total,
      solvedCount: stats.solved,
      percent: stats.percent,
      updatedAt: list.updatedAt,
    };
  });
}

export async function getProblemListBySlug(
  slug: string,
  viewerUserId?: string
): Promise<ProblemListDetail | null> {
  const list = await prisma.problemList.findUnique({
    where: { slug },
    include: { items: { orderBy: [{ position: "asc" }, { addedAt: "asc" }] } },
  });
  if (!list) return null;

  const isOwner = Boolean(viewerUserId && viewerUserId === list.userId);
  if (!list.isPublic && !isOwner) return null;

  const problemIds = list.items.map((i) => i.problemId);
  const [problems, progressMap, ownerNames] = await Promise.all([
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
    resolveProgressMap(viewerUserId, problemIds),
    resolveOwnerNames([list.userId]),
  ]);

  const byId = new Map(problems.map((p) => [p.id, p]));
  const items = list.items
    .map((item) => {
      const p = byId.get(item.problemId);
      if (!p) return null;
      return {
        problemId: p.id,
        position: item.position,
        number: p.number,
        slug: p.slug,
        title: p.title,
        difficulty: p.difficulty,
        status: progressMap.get(p.id) ?? ("NOT_STARTED" as ProblemStatus),
        patterns: p.patterns.map((row) => row.pattern),
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  return {
    id: list.id,
    slug: list.slug,
    title: list.title,
    description: list.description,
    isPublic: list.isPublic,
    ownerId: list.userId,
    ownerName: ownerNames.get(list.userId) ?? null,
    isOwner,
    progress: computeProgressStats(items),
    items,
  };
}

export async function getListsForProblemPicker(
  userId: string,
  problemId: string
): Promise<{ id: string; title: string; contains: boolean }[]> {
  const lists = await prisma.problemList.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      items: { where: { problemId }, select: { problemId: true } },
    },
  });
  return lists.map((l) => ({
    id: l.id,
    title: l.title,
    contains: l.items.length > 0,
  }));
}

export async function createProblemList(params: {
  userId: string;
  title: string;
  description?: string | null;
  isPublic?: boolean;
}) {
  const title = params.title.trim();
  if (title.length < 2 || title.length > 80) {
    throw new Error("List title must be between 2 and 80 characters.");
  }
  return prisma.problemList.create({
    data: {
      userId: params.userId,
      slug: makeUniqueSlug(title),
      title,
      description: params.description?.trim().slice(0, 500) || null,
      isPublic: Boolean(params.isPublic),
    },
  });
}

export async function updateProblemList(params: {
  listId: string;
  userId: string;
  title?: string;
  description?: string | null;
  isPublic?: boolean;
}) {
  const existing = await prisma.problemList.findUnique({
    where: { id: params.listId },
    select: { id: true, userId: true },
  });
  if (!existing || existing.userId !== params.userId) {
    throw new Error("List not found or unauthorized.");
  }
  const title = params.title?.trim();
  if (title !== undefined && (title.length < 2 || title.length > 80)) {
    throw new Error("List title must be between 2 and 80 characters.");
  }
  return prisma.problemList.update({
    where: { id: existing.id },
    data: {
      ...(title !== undefined ? { title } : {}),
      ...(params.description !== undefined
        ? { description: params.description?.trim().slice(0, 500) || null }
        : {}),
      ...(params.isPublic !== undefined ? { isPublic: params.isPublic } : {}),
    },
  });
}

export async function deleteProblemList(listId: string, userId: string) {
  const deleted = await prisma.problemList.deleteMany({
    where: { id: listId, userId },
  });
  if (deleted.count !== 1) throw new Error("List not found or unauthorized.");
}

export async function addProblemToList(
  listId: string,
  userId: string,
  problemId: string
) {
  const list = await prisma.problemList.findFirst({
    where: { id: listId, userId },
    select: { id: true, _count: { select: { items: true } } },
  });
  if (!list) throw new Error("List not found or unauthorized.");

  const problem = await prisma.problem.findFirst({
    where: { id: problemId, status: "PUBLISHED" },
    select: { id: true },
  });
  if (!problem) throw new Error("Published problem not found.");

  await prisma.problemListItem.upsert({
    where: { listId_problemId: { listId: list.id, problemId: problem.id } },
    create: {
      listId: list.id,
      problemId: problem.id,
      position: list._count.items,
    },
    update: {},
  });
  await prisma.problemList.update({
    where: { id: list.id },
    data: { updatedAt: new Date() },
  });
}

export async function removeProblemFromList(
  listId: string,
  userId: string,
  problemId: string
) {
  const list = await prisma.problemList.findFirst({
    where: { id: listId, userId },
    select: { id: true },
  });
  if (!list) throw new Error("List not found or unauthorized.");

  await prisma.problemListItem.deleteMany({
    where: { listId: list.id, problemId },
  });
}

export async function reorderProblemListItem(
  listId: string,
  userId: string,
  problemId: string,
  direction: "up" | "down"
) {
  const list = await prisma.problemList.findFirst({
    where: { id: listId, userId },
    include: { items: { orderBy: [{ position: "asc" }, { addedAt: "asc" }] } },
  });
  if (!list) throw new Error("List not found or unauthorized.");

  const currentIds = list.items.map((i) => i.problemId);
  const nextIds = moveItemId(currentIds, problemId, direction);
  if (nextIds === currentIds) return;

  await prisma.$transaction(
    nextIds.map((pid, idx) =>
      prisma.problemListItem.update({
        where: { listId_problemId: { listId: list.id, problemId: pid } },
        data: { position: idx },
      })
    )
  );
}

export async function duplicateProblemList(sourceSlug: string, userId: string) {
  const source = await prisma.problemList.findUnique({
    where: { slug: sourceSlug },
    include: { items: { orderBy: [{ position: "asc" }, { addedAt: "asc" }] } },
  });
  if (!source) throw new Error("Source list not found.");
  if (!source.isPublic && source.userId !== userId) {
    throw new Error("You cannot duplicate a private list.");
  }

  return prisma.$transaction(async (tx) => {
    const title = `${source.title} (Copy)`.slice(0, 80);
    const created = await tx.problemList.create({
      data: {
        userId,
        slug: makeUniqueSlug(title),
        title,
        description: source.description,
        isPublic: false,
      },
    });
    if (source.items.length > 0) {
      await tx.problemListItem.createMany({
        data: source.items.map((item, idx) => ({
          listId: created.id,
          problemId: item.problemId,
          position: idx,
        })),
      });
    }
    return created;
  });
}
