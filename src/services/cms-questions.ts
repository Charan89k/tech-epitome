import "server-only";

import { nanoid } from "nanoid";
import { Prisma } from "@/generated/prisma/client";
import type {
  CmsQuestionStatus,
  CmsQuestionType,
  ContentDestination,
  Difficulty,
} from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import {
  buildServerOnlyAnswerKey,
  buildVersionPayload,
  canAccessCmsQuestion,
  canTransitionStatus,
  evaluateQuestionQuality,
  slugifyCms,
  type CmsAccessActor,
  type CreateCmsQuestionInput,
} from "@/lib/cms/questions";
import { parseAndValidateImport } from "@/lib/cms/import-export";
import { scopeOf, type MemberContext } from "@/lib/tenancy/context";
import { withTenantScope } from "@/lib/tenancy/scope";
import { getUserEntitlements } from "@/services/entitlements";

export class CmsQuestionError extends Error {
  constructor(
    public readonly code:
      | "not_found"
      | "forbidden"
      | "invalid"
      | "conflict"
      | "quality_failed",
    message: string,
    public readonly status: number = 400
  ) {
    super(message);
    this.name = "CmsQuestionError";
  }
}

export type AdminActor = { id: string; email: string; role: "ADMIN" };

async function writeCmsAudit(
  tx: Prisma.TransactionClient,
  actor: { id: string; email: string },
  action: string,
  entity: string,
  entityId: string,
  summary: string
) {
  await tx.auditLog.create({
    data: {
      actorId: actor.id,
      actorEmail: actor.email,
      action,
      entity,
      entityId,
      summary: summary.slice(0, 500),
    },
  });
}

async function nextQuestionCode(tx: Prisma.TransactionClient): Promise<string> {
  const count = await tx.cmsQuestion.count();
  return `Q-${1001 + count}-${nanoid(4).toUpperCase()}`;
}

async function uniqueQuestionSlug(
  tx: Prisma.TransactionClient,
  title: string
): Promise<string> {
  const base = slugifyCms(title);
  const exists = await tx.cmsQuestion.findUnique({ where: { slug: base }, select: { id: true } });
  if (!exists) return base;
  return `${base}-${nanoid(5).toLowerCase()}`;
}

// --- Overview Analytics (100% live DB counts) --------------------------------

export async function getCmsOverview() {
  const [
    total,
    byStatus,
    byType,
    byDifficulty,
    learnFree,
    learnPaid,
    campusGlobal,
    campusInstitution,
    recentCreated,
    recentUpdated,
    collections,
    subjects,
    topics,
    importJobs,
  ] = await prisma.$transaction([
    prisma.cmsQuestion.count(),
    prisma.cmsQuestion.groupBy({
      by: ["status"],
      orderBy: { status: "asc" },
      _count: { _all: true },
    }),
    prisma.cmsQuestion.groupBy({
      by: ["type"],
      orderBy: { type: "asc" },
      _count: { _all: true },
    }),
    prisma.cmsQuestion.groupBy({
      by: ["difficulty"],
      orderBy: { difficulty: "asc" },
      _count: { _all: true },
    }),
    prisma.cmsQuestion.count({ where: { destinations: { has: "LEARN_FREE" } } }),
    prisma.cmsQuestion.count({ where: { destinations: { has: "LEARN_PAID" } } }),
    prisma.cmsQuestion.count({ where: { destinations: { has: "CAMPUS_GLOBAL" } } }),
    prisma.cmsQuestion.count({ where: { destinations: { has: "CAMPUS_INSTITUTION" } } }),
    prisma.cmsQuestion.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        code: true,
        title: true,
        type: true,
        difficulty: true,
        status: true,
        destinations: true,
        createdAt: true,
      },
    }),
    prisma.cmsQuestion.findMany({
      orderBy: { updatedAt: "desc" },
      take: 6,
      select: {
        id: true,
        code: true,
        title: true,
        type: true,
        difficulty: true,
        status: true,
        destinations: true,
        updatedAt: true,
      },
    }),
    prisma.cmsQuestionCollection.count(),
    prisma.cmsSubject.count({ where: { active: true } }),
    prisma.cmsTopic.count({ where: { active: true } }),
    prisma.cmsImportJob.count(),
  ]);

  const statusCounts: Record<string, number> = {};
  for (const r of byStatus) {
    statusCounts[r.status] =
      typeof r._count === "object" && r._count ? (r._count._all ?? 0) : 0;
  }

  const typeCounts: Record<string, number> = {};
  for (const r of byType) {
    typeCounts[r.type] =
      typeof r._count === "object" && r._count ? (r._count._all ?? 0) : 0;
  }

  const difficultyCounts: Record<string, number> = {};
  for (const r of byDifficulty) {
    difficultyCounts[r.difficulty] =
      typeof r._count === "object" && r._count ? (r._count._all ?? 0) : 0;
  }

  return {
    total,
    statusCounts,
    typeCounts,
    difficultyCounts,
    destinations: {
      learnFree,
      learnPaid,
      campusGlobal,
      campusInstitution,
    },
    counts: { collections, subjects, topics, importJobs },
    recentCreated,
    recentUpdated,
  };
}

// --- Admin Question List (server-side search, filters, sorting, paging) ------

export type CmsQuestionListFilters = {
  q?: string;
  type?: CmsQuestionType;
  difficulty?: Difficulty;
  status?: CmsQuestionStatus;
  destination?: ContentDestination;
  subjectId?: string;
  topicId?: string;
  institutionId?: string;
  sort?: "updated" | "created" | "title";
  page?: number;
  perPage?: number;
};

export async function listAdminCmsQuestions(filters: CmsQuestionListFilters) {
  const page = Math.max(1, filters.page ?? 1);
  const perPage = Math.min(100, Math.max(5, filters.perPage ?? 20));
  const where: Prisma.CmsQuestionWhereInput = {};

  if (filters.q?.trim()) {
    const term = filters.q.trim();
    where.OR = [
      { title: { contains: term, mode: "insensitive" } },
      { code: { contains: term, mode: "insensitive" } },
      { tags: { has: term.toLowerCase() } },
    ];
  }
  if (filters.type) where.type = filters.type;
  if (filters.difficulty) where.difficulty = filters.difficulty;
  if (filters.status) where.status = filters.status;
  if (filters.destination) where.destinations = { has: filters.destination };
  if (filters.subjectId) where.subjectId = filters.subjectId;
  if (filters.topicId) where.topicId = filters.topicId;
  if (filters.institutionId) where.institutionId = filters.institutionId;

  const orderBy: Prisma.CmsQuestionOrderByWithRelationInput =
    filters.sort === "created"
      ? { createdAt: "desc" }
      : filters.sort === "title"
        ? { title: "asc" }
        : { updatedAt: "desc" };

  const [items, total] = await prisma.$transaction([
    prisma.cmsQuestion.findMany({
      where,
      orderBy,
      skip: (page - 1) * perPage,
      take: perPage,
      select: {
        id: true,
        code: true,
        slug: true,
        type: true,
        title: true,
        difficulty: true,
        status: true,
        destinations: true,
        institutionId: true,
        tags: true,
        marks: true,
        negativeMarks: true,
        currentVersion: true,
        publishedVersion: true,
        completenessScore: true,
        updatedAt: true,
        createdAt: true,
        subject: { select: { name: true } },
        topic: { select: { name: true } },
      },
    }),
    prisma.cmsQuestion.count({ where }),
  ]);

  return {
    items: items.map((i) => ({ ...i, negativeMarks: Number(i.negativeMarks) })),
    total,
    page,
    perPage,
    totalPages: Math.max(1, Math.ceil(total / perPage)),
  };
}

// --- Create & Update with Immutable Versioning -------------------------------

export async function createCmsQuestion(
  actor: { id: string; email: string },
  input: CreateCmsQuestionInput
) {
  const quality = evaluateQuestionQuality(input);

  // Enforce institution ownership rule for CAMPUS_INSTITUTION questions.
  if (input.destinations.includes("CAMPUS_INSTITUTION") && !input.institutionId) {
    throw new CmsQuestionError(
      "invalid",
      "An institution must be selected for Campus (College) destination.",
      400
    );
  }

  return prisma.$transaction(async (tx) => {
    const code = await nextQuestionCode(tx);
    const slug = await uniqueQuestionSlug(tx, input.title);

    const question = await tx.cmsQuestion.create({
      data: {
        code,
        slug,
        type: input.type,
        title: input.title,
        difficulty: input.difficulty,
        status: "DRAFT",
        destinations: input.destinations,
        institutionId: input.institutionId ?? null,
        subjectId: input.subjectId ?? null,
        topicId: input.topicId ?? null,
        subtopicId: input.subtopicId ?? null,
        tags: input.tags.map((t) => t.toLowerCase()),
        marks: input.marks,
        negativeMarks: new Prisma.Decimal(input.negativeMarks),
        timeLimitSeconds: input.timeLimitSeconds ?? null,
        source: input.source,
        completenessScore: quality.score,
        currentVersion: 1,
        createdById: actor.id,
        updatedById: actor.id,
      },
    });

    await tx.cmsQuestionVersion.create({
      data: {
        questionId: question.id,
        version: 1,
        title: input.title,
        statement: input.statement,
        codeSnippet: input.codeSnippet ?? null,
        assets: input.assets,
        payload: buildVersionPayload(input),
        answerKey: buildServerOnlyAnswerKey(input),
        explanation: input.explanation ?? null,
        completenessScore: quality.score,
        changeNote: input.changeNote ?? "Initial draft",
        createdById: actor.id,
      },
    });

    if (input.testCases && input.testCases.length > 0) {
      await tx.cmsQuestionTestCase.createMany({
        data: input.testCases.map((tc, idx) => ({
          questionId: question.id,
          version: 1,
          input: tc.input,
          expectedOutput: tc.expectedOutput,
          isHidden: tc.isHidden,
          weight: tc.weight,
          sortOrder: idx,
        })),
      });
    }

    await writeCmsAudit(
      tx,
      actor,
      "cms.question.created",
      "cms_question",
      question.id,
      `Created ${question.code} (${question.type}) "${question.title}"`
    );

    return { question, quality };
  });
}

export async function updateCmsQuestionVersion(
  actor: { id: string; email: string },
  questionId: string,
  input: CreateCmsQuestionInput
) {
  const existing = await prisma.cmsQuestion.findUnique({ where: { id: questionId } });
  if (!existing) throw new CmsQuestionError("not_found", "Question not found.", 404);

  if (input.destinations.includes("CAMPUS_INSTITUTION") && !input.institutionId) {
    throw new CmsQuestionError(
      "invalid",
      "An institution must be selected for Campus (College) destination.",
      400
    );
  }

  const quality = evaluateQuestionQuality(input);
  const nextVersion = existing.currentVersion + 1;

  return prisma.$transaction(async (tx) => {
    const question = await tx.cmsQuestion.update({
      where: { id: questionId },
      data: {
        type: input.type,
        title: input.title,
        difficulty: input.difficulty,
        destinations: input.destinations,
        institutionId: input.institutionId ?? null,
        subjectId: input.subjectId ?? null,
        topicId: input.topicId ?? null,
        subtopicId: input.subtopicId ?? null,
        tags: input.tags.map((t) => t.toLowerCase()),
        marks: input.marks,
        negativeMarks: new Prisma.Decimal(input.negativeMarks),
        timeLimitSeconds: input.timeLimitSeconds ?? null,
        source: input.source,
        completenessScore: quality.score,
        currentVersion: nextVersion,
        updatedById: actor.id,
      },
    });

    await tx.cmsQuestionVersion.create({
      data: {
        questionId,
        version: nextVersion,
        title: input.title,
        statement: input.statement,
        codeSnippet: input.codeSnippet ?? null,
        assets: input.assets,
        payload: buildVersionPayload(input),
        answerKey: buildServerOnlyAnswerKey(input),
        explanation: input.explanation ?? null,
        completenessScore: quality.score,
        changeNote: input.changeNote ?? `Updated to v${nextVersion}`,
        createdById: actor.id,
      },
    });

    if (input.testCases && input.testCases.length > 0) {
      await tx.cmsQuestionTestCase.createMany({
        data: input.testCases.map((tc, idx) => ({
          questionId,
          version: nextVersion,
          input: tc.input,
          expectedOutput: tc.expectedOutput,
          isHidden: tc.isHidden,
          weight: tc.weight,
          sortOrder: idx,
        })),
      });
    }

    await writeCmsAudit(
      tx,
      actor,
      "cms.question.versioned",
      "cms_question",
      question.id,
      `Saved v${nextVersion} of ${question.code} "${question.title}"`
    );

    return { question, quality };
  });
}

export async function transitionCmsQuestionStatus(
  actor: { id: string; email: string },
  questionId: string,
  targetStatus: CmsQuestionStatus,
  options?: { scheduledFor?: Date | null }
) {
  const existing = await prisma.cmsQuestion.findUnique({
    where: { id: questionId },
    include: {
      versions: {
        where: { version: undefined },
        orderBy: { version: "desc" },
        take: 1,
      },
      testCases: { orderBy: { sortOrder: "asc" } },
    },
  });
  if (!existing) throw new CmsQuestionError("not_found", "Question not found.", 404);
  if (!canTransitionStatus(existing.status, targetStatus)) {
    throw new CmsQuestionError(
      "conflict",
      `Cannot transition from ${existing.status} to ${targetStatus}.`,
      409
    );
  }

  // Quality gate before publishing or scheduling.
  if (targetStatus === "PUBLISHED" || targetStatus === "SCHEDULED") {
    const latest = existing.versions[0];
    if (!latest) {
      throw new CmsQuestionError("quality_failed", "Question has no content version.", 400);
    }
    const payload = (latest.payload ?? {}) as Record<string, unknown>;
    const answerKey = (latest.answerKey ?? {}) as Record<string, unknown>;
    const latestTests = existing.testCases.filter((tc) => tc.version === latest.version);

    const quality = evaluateQuestionQuality({
      type: existing.type,
      title: latest.title,
      difficulty: existing.difficulty,
      destinations: existing.destinations,
      institutionId: existing.institutionId,
      subjectId: existing.subjectId,
      topicId: existing.topicId,
      subtopicId: existing.subtopicId,
      tags: existing.tags,
      marks: existing.marks,
      negativeMarks: Number(existing.negativeMarks),
      timeLimitSeconds: existing.timeLimitSeconds,
      source: existing.source,
      statement: latest.statement,
      codeSnippet: latest.codeSnippet,
      explanation: latest.explanation,
      assets: [],
      options: (payload.options as { id: string; text: string }[] | undefined) ?? [],
      correctOptionIds: (answerKey.correctOptionIds as string[] | undefined) ?? [],
      expectedTextAnswer: (answerKey.expectedTextAnswer as string | null) ?? null,
      languages: (payload.languages as string[] | undefined) ?? [],
      inputFormat: (payload.inputFormat as string | null) ?? null,
      outputFormat: (payload.outputFormat as string | null) ?? null,
      testCases: latestTests.map((t) => ({
        input: t.input,
        expectedOutput: t.expectedOutput,
        isHidden: t.isHidden,
        weight: t.weight,
      })),
    });

    if (!quality.publishable) {
      throw new CmsQuestionError(
        "quality_failed",
        `Cannot publish: ${quality.errors.join(" ")}`,
        400
      );
    }
  }

  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const updated = await tx.cmsQuestion.update({
      where: { id: questionId },
      data: {
        status: targetStatus,
        scheduledFor: targetStatus === "SCHEDULED" ? (options?.scheduledFor ?? null) : null,
        reviewedById:
          targetStatus === "APPROVED" || targetStatus === "REJECTED"
            ? actor.id
            : existing.reviewedById,
        publishedById: targetStatus === "PUBLISHED" ? actor.id : existing.publishedById,
        publishedAt: targetStatus === "PUBLISHED" ? now : existing.publishedAt,
        publishedVersion:
          targetStatus === "PUBLISHED" ? existing.currentVersion : existing.publishedVersion,
        archivedAt: targetStatus === "ARCHIVED" ? now : null,
        updatedById: actor.id,
      },
    });

    await writeCmsAudit(
      tx,
      actor,
      `cms.question.${targetStatus.toLowerCase()}`,
      "cms_question",
      questionId,
      `Changed ${existing.code} status from ${existing.status} to ${targetStatus}`
    );

    return updated;
  });
}

export async function bulkUpdateCmsQuestionStatus(
  actor: { id: string; email: string },
  ids: string[],
  targetStatus: "PUBLISHED" | "ARCHIVED" | "DRAFT"
) {
  const results: { id: string; ok: boolean; error?: string }[] = [];
  for (const id of ids.slice(0, 100)) {
    try {
      await transitionCmsQuestionStatus(actor, id, targetStatus);
      results.push({ id, ok: true });
    } catch (err) {
      results.push({
        id,
        ok: false,
        error: err instanceof Error ? err.message : "Failed",
      });
    }
  }
  return results;
}

export async function getAdminCmsQuestion(questionId: string) {
  const question = await prisma.cmsQuestion.findUnique({
    where: { id: questionId },
    include: {
      subject: true,
      topic: true,
      subtopic: true,
      versions: { orderBy: { version: "desc" } },
      testCases: { orderBy: [{ version: "desc" }, { sortOrder: "asc" }] },
    },
  });
  if (!question) return null;
  return {
    ...question,
    negativeMarks: Number(question.negativeMarks),
  };
}

// --- Safe Student / Learner Reads (NEVER exposes answers or hidden tests) ----

export async function buildAccessActor(
  user: { id: string; role: "USER" | "ADMIN" } | null
): Promise<CmsAccessActor> {
  if (!user) return null;
  if (user.role === "ADMIN") {
    return { id: user.id, role: "ADMIN", activeInstitutionIds: [] };
  }
  const memberships = await prisma.institutionMembership.findMany({
    where: { userId: user.id, status: "ACTIVE", institution: { status: "ACTIVE" } },
    select: { institutionId: true },
  });
  return {
    id: user.id,
    role: user.role,
    activeInstitutionIds: memberships.map((m) => m.institutionId),
  };
}

export async function listPublicLearnCmsQuestions(params: {
  user: { id: string; role: "USER" | "ADMIN" } | null;
  type?: CmsQuestionType;
  difficulty?: Difficulty;
  page?: number;
}) {
  const entitlements = await getUserEntitlements(params.user?.id);
  const page = Math.max(1, params.page ?? 1);
  const perPage = 20;

  const where: Prisma.CmsQuestionWhereInput = {
    status: "PUBLISHED",
    OR: [
      { destinations: { has: "LEARN_FREE" } },
      { destinations: { has: "LEARN_PAID" } },
    ],
  };
  if (params.type) where.type = params.type;
  if (params.difficulty) where.difficulty = params.difficulty;

  const [items, total] = await prisma.$transaction([
    prisma.cmsQuestion.findMany({
      where,
      orderBy: { publishedAt: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
      select: {
        id: true,
        code: true,
        slug: true,
        type: true,
        title: true,
        difficulty: true,
        destinations: true,
        tags: true,
        marks: true,
        subject: { select: { name: true } },
        topic: { select: { name: true } },
      },
    }),
    prisma.cmsQuestion.count({ where }),
  ]);

  return {
    isPaid: entitlements.isPaid,
    items: items.map((item) => {
      const isFree = item.destinations.includes("LEARN_FREE");
      const locked = !isFree && !entitlements.isPaid && params.user?.role !== "ADMIN";
      return {
        ...item,
        access: isFree ? ("FREE" as const) : ("PAID" as const),
        locked,
      };
    }),
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / perPage)),
  };
}

/**
 * Fetches a single CMS question for a learner/student with strict server-side
 * access checks. Structurally strips `answerKey`, `explanation`, and ALL
 * `isHidden: true` test cases.
 */
export async function getSafeCmsQuestionForViewer(params: {
  user: { id: string; role: "USER" | "ADMIN" } | null;
  questionIdOrSlug: string;
}) {
  const question = await prisma.cmsQuestion.findFirst({
    where: {
      OR: [
        { id: params.questionIdOrSlug },
        { slug: params.questionIdOrSlug },
      ],
    },
    select: {
      id: true,
      code: true,
      slug: true,
      type: true,
      title: true,
      difficulty: true,
      status: true,
      destinations: true,
      institutionId: true,
      createdById: true,
      tags: true,
      marks: true,
      negativeMarks: true,
      timeLimitSeconds: true,
      publishedVersion: true,
      currentVersion: true,
      subject: { select: { name: true } },
      topic: { select: { name: true } },
    },
  });
  if (!question) throw new CmsQuestionError("not_found", "Question not found.", 404);

  const [actor, entitlements] = await Promise.all([
    buildAccessActor(params.user),
    getUserEntitlements(params.user?.id),
  ]);

  const access = canAccessCmsQuestion({
    actor,
    entitlement: { isPaid: entitlements.isPaid },
    question,
  });

  if (!access.allowed) {
    throw new CmsQuestionError(
      "forbidden",
      access.reason === "paid_required"
        ? "This question requires an active Learn Pro subscription."
        : "You do not have access to this question.",
      access.reason === "unauthenticated" ? 401 : 403
    );
  }

  const versionNumber = question.publishedVersion ?? question.currentVersion;
  const [version, publicTests] = await Promise.all([
    prisma.cmsQuestionVersion.findUnique({
      where: { questionId_version: { questionId: question.id, version: versionNumber } },
      select: {
        version: true,
        title: true,
        statement: true,
        codeSnippet: true,
        assets: true,
        payload: true,
        // Explicitly omit `answerKey` and `explanation`!
      },
    }),
    prisma.cmsQuestionTestCase.findMany({
      where: { questionId: question.id, version: versionNumber, isHidden: false },
      orderBy: { sortOrder: "asc" },
      select: { id: true, input: true, expectedOutput: true },
    }),
  ]);

  if (!version) throw new CmsQuestionError("not_found", "Question version not found.", 404);

  return {
    id: question.id,
    code: question.code,
    slug: question.slug,
    type: question.type,
    title: version.title,
    difficulty: question.difficulty,
    tags: question.tags,
    marks: question.marks,
    negativeMarks: Number(question.negativeMarks),
    timeLimitSeconds: question.timeLimitSeconds,
    subject: question.subject?.name ?? null,
    topic: question.topic?.name ?? null,
    statement: version.statement,
    codeSnippet: version.codeSnippet,
    assets: version.assets,
    payload: version.payload,
    sampleTestCases: publicTests,
  };
}

// --- Campus Exam Bridge: Snapshot published CMS question into a college Bank -

export async function copyCmsQuestionToCollegeBank(
  ctx: MemberContext,
  cmsQuestionId: string,
  bankId: string
) {
  const cmsQ = await prisma.cmsQuestion.findUnique({
    where: { id: cmsQuestionId },
    include: {
      topic: { select: { name: true } },
    },
  });
  if (!cmsQ) throw new CmsQuestionError("not_found", "Question not found.", 404);

  const access = canAccessCmsQuestion({
    actor: {
      id: ctx.user.id,
      role: ctx.platformAdmin ? "ADMIN" : "USER",
      activeInstitutionIds: [ctx.institution.id],
    },
    entitlement: { isPaid: false },
    question: cmsQ,
  });

  // Only allow copying published CAMPUS_GLOBAL or own CAMPUS_INSTITUTION items
  const campusAllowed =
    cmsQ.status === "PUBLISHED" &&
    (cmsQ.destinations.includes("CAMPUS_GLOBAL") ||
      (cmsQ.destinations.includes("CAMPUS_INSTITUTION") &&
        cmsQ.institutionId === ctx.institution.id));

  if (!access.allowed || (!campusAllowed && !ctx.platformAdmin)) {
    throw new CmsQuestionError(
      "forbidden",
      "Only published Campus questions authorised for your college may be imported.",
      403
    );
  }

  const versionNumber = cmsQ.publishedVersion ?? cmsQ.currentVersion;
  const version = await prisma.cmsQuestionVersion.findUnique({
    where: { questionId_version: { questionId: cmsQ.id, version: versionNumber } },
  });
  if (!version) throw new CmsQuestionError("not_found", "Published version not found.", 404);

  const payload = (version.payload ?? {}) as { options?: { id: string; text: string }[] };
  const answerKey = (version.answerKey ?? {}) as { correctOptionIds?: string[] };
  const isChoice =
    cmsQ.type === "MCQ_SINGLE" ||
    cmsQ.type === "MCQ_MULTI" ||
    cmsQ.type === "APTITUDE" ||
    cmsQ.type === "TRUE_FALSE";

  return withTenantScope(scopeOf(ctx), async (tx) => {
    const bank = await tx.questionBank.findFirst({
      where: { id: bankId, institutionId: ctx.institution.id, archivedAt: null },
      select: { id: true, name: true },
    });
    if (!bank) throw new CmsQuestionError("not_found", "College question bank not found.", 404);

    const created = await tx.bankQuestion.create({
      data: {
        institutionId: ctx.institution.id,
        bankId: bank.id,
        kind: isChoice ? "CHOICE" : "CODING",
        type:
          cmsQ.type === "MCQ_MULTI"
            ? "MULTI_SELECT"
            : cmsQ.type === "TRUE_FALSE"
              ? "TRUE_FALSE"
              : isChoice
                ? "MULTIPLE_CHOICE"
                : null,
        category: cmsQ.topic?.name ?? cmsQ.type,
        prompt: version.statement,
        code: version.codeSnippet,
        options: isChoice ? (payload.options ?? []) : [],
        answer: isChoice
          ? cmsQ.type === "MCQ_MULTI"
            ? (answerKey.correctOptionIds ?? [])
            : (answerKey.correctOptionIds?.[0] ?? Prisma.JsonNull)
          : undefined,
        explanation: version.explanation,
        problemId: isChoice ? null : cmsQ.linkedProblemId,
        points: cmsQ.marks,
        createdById: ctx.user.id,
      },
      select: { id: true },
    });

    return { bankQuestionId: created.id, sourceCode: cmsQ.code, sourceVersion: versionNumber };
  });
}

// --- Taxonomy Management (safe deactivation, never breaks referenced rows) ---

export async function listTaxonomy() {
  return prisma.cmsSubject.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      topics: {
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        include: {
          _count: { select: { topicQuestions: true, subtopicQuestions: true } },
        },
      },
      _count: { select: { questions: true } },
    },
  });
}

export async function upsertCmsSubject(
  actor: { id: string; email: string },
  input: { id?: string; name: string; description?: string | null; active?: boolean }
) {
  const slug = slugifyCms(input.name);
  return prisma.$transaction(async (tx) => {
    const row = input.id
      ? await tx.cmsSubject.update({
          where: { id: input.id },
          data: {
            name: input.name,
            description: input.description ?? null,
            active: input.active ?? true,
          },
        })
      : await tx.cmsSubject.create({
          data: {
            slug,
            name: input.name,
            description: input.description ?? null,
            active: input.active ?? true,
          },
        });
    await writeCmsAudit(
      tx,
      actor,
      input.id ? "cms.subject.updated" : "cms.subject.created",
      "cms_subject",
      row.id,
      `${input.id ? "Updated" : "Created"} subject "${row.name}"`
    );
    return row;
  });
}

export async function upsertCmsTopic(
  actor: { id: string; email: string },
  input: {
    id?: string;
    subjectId: string;
    parentId?: string | null;
    name: string;
    active?: boolean;
  }
) {
  const slug = slugifyCms(input.name);
  return prisma.$transaction(async (tx) => {
    const row = input.id
      ? await tx.cmsTopic.update({
          where: { id: input.id },
          data: {
            name: input.name,
            parentId: input.parentId ?? null,
            active: input.active ?? true,
          },
        })
      : await tx.cmsTopic.create({
          data: {
            subjectId: input.subjectId,
            parentId: input.parentId ?? null,
            slug,
            name: input.name,
            active: input.active ?? true,
          },
        });
    await writeCmsAudit(
      tx,
      actor,
      input.id ? "cms.topic.updated" : "cms.topic.created",
      "cms_topic",
      row.id,
      `${input.id ? "Updated" : "Created"} topic "${row.name}"`
    );
    return row;
  });
}

// --- Collections (reusable, zero duplication) --------------------------------

export async function listCmsCollections() {
  return prisma.cmsQuestionCollection.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      _count: { select: { items: true } },
    },
  });
}

export async function createCmsCollection(
  actor: { id: string; email: string },
  input: {
    name: string;
    description?: string | null;
    destinations: ContentDestination[];
    isDynamic?: boolean;
    filterRule?: Record<string, unknown> | null;
  }
) {
  const baseSlug = slugifyCms(input.name);
  return prisma.$transaction(async (tx) => {
    const exists = await tx.cmsQuestionCollection.findUnique({ where: { slug: baseSlug } });
    const slug = exists ? `${baseSlug}-${nanoid(4).toLowerCase()}` : baseSlug;
    const row = await tx.cmsQuestionCollection.create({
      data: {
        slug,
        name: input.name,
        description: input.description ?? null,
        destinations: input.destinations,
        isDynamic: Boolean(input.isDynamic),
        filterRule: input.filterRule
          ? (input.filterRule as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        status: "DRAFT",
        createdById: actor.id,
        updatedById: actor.id,
      },
    });
    await writeCmsAudit(
      tx,
      actor,
      "cms.collection.created",
      "cms_question_collection",
      row.id,
      `Created collection "${row.name}"`
    );
    return row;
  });
}

// --- Bulk Import Execution & Job History -------------------------------------

export async function runCmsBulkImport(
  actor: { id: string; email: string },
  params: { format: "csv" | "json"; filename: string; raw: string }
) {
  const existing = await prisma.cmsQuestion.findMany({ select: { title: true } });
  const preview = parseAndValidateImport({
    format: params.format,
    raw: params.raw,
    existingTitles: existing.map((e) => e.title),
  });

  const job = await prisma.cmsImportJob.create({
    data: {
      format: params.format,
      filename: params.filename.slice(0, 200),
      status: "VALIDATING",
      totalRows: preview.totalRows,
      createdById: actor.id,
    },
  });

  let successCount = 0;
  const errors: { row: number; title: string; errors: string[] }[] = [];
  const warnings: { row: number; title: string; warnings: string[] }[] = [];

  for (const row of preview.rows) {
    if (row.status === "valid" && row.parsed) {
      try {
        // Imported rows ALWAYS land as DRAFT until explicitly reviewed/published.
        await createCmsQuestion(actor, row.parsed);
        successCount += 1;
        if (row.warnings.length > 0) {
          warnings.push({ row: row.rowNumber, title: row.title, warnings: row.warnings });
        }
      } catch (err) {
        errors.push({
          row: row.rowNumber,
          title: row.title,
          errors: [err instanceof Error ? err.message : "Database insert failed"],
        });
      }
    } else if (row.status === "invalid") {
      errors.push({ row: row.rowNumber, title: row.title, errors: row.errors });
    }
  }

  const failedCount = errors.length;
  const finalStatus =
    successCount === 0 && failedCount > 0
      ? "FAILED"
      : failedCount > 0 || preview.duplicateCount > 0
        ? "PARTIAL"
        : "COMPLETED";

  const updatedJob = await prisma.cmsImportJob.update({
    where: { id: job.id },
    data: {
      status: finalStatus,
      successCount,
      failedCount,
      duplicateCount: preview.duplicateCount,
      errors,
      warnings,
      completedAt: new Date(),
    },
  });

  return { job: updatedJob, preview };
}

export async function listCmsImportJobs() {
  return prisma.cmsImportJob.findMany({
    orderBy: { createdAt: "desc" },
    take: 25,
  });
}
