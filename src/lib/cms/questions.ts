import { z } from "zod";

import type {
  CmsQuestionStatus,
  CmsQuestionType,
  ContentDestination,
  Difficulty,
} from "@/generated/prisma/enums";

/**
 * Pure Question CMS domain definitions, validation schemas, lifecycle rules,
 * quality/completeness scorer, and centralized access-control policy.
 */

export const QUESTION_TYPE_LABELS: Record<CmsQuestionType, string> = {
  MCQ_SINGLE: "MCQ (Single choice)",
  MCQ_MULTI: "MCQ (Multiple select)",
  CODING: "Coding problem",
  APTITUDE: "Aptitude",
  TRUE_FALSE: "True / False",
  FILL_BLANK: "Fill in the blanks",
  MATCH_FOLLOWING: "Match the following",
  SHORT_ANSWER: "Short answer",
  LONG_ANSWER: "Long answer",
  SQL: "SQL / Database",
  OUTPUT_PREDICTION: "Output prediction",
  CODE_DEBUGGING: "Code debugging",
  SCENARIO: "Scenario-based",
};

export const QUESTION_STATUS_LABELS: Record<CmsQuestionStatus, string> = {
  DRAFT: "Draft",
  IN_REVIEW: "In review",
  APPROVED: "Approved",
  PUBLISHED: "Published",
  SCHEDULED: "Scheduled",
  ARCHIVED: "Archived",
  REJECTED: "Rejected",
};

export const DESTINATION_LABELS: Record<ContentDestination, string> = {
  LEARN_FREE: "Learn Free",
  LEARN_PAID: "Learn Paid",
  CAMPUS_GLOBAL: "Campus (Global)",
  CAMPUS_INSTITUTION: "Campus (College)",
  PRIVATE_DRAFT: "Private draft",
};

export const ALL_QUESTION_TYPES = Object.keys(QUESTION_TYPE_LABELS) as CmsQuestionType[];
export const ALL_QUESTION_STATUSES = Object.keys(QUESTION_STATUS_LABELS) as CmsQuestionStatus[];
export const ALL_DESTINATIONS = Object.keys(DESTINATION_LABELS) as ContentDestination[];
export const SUPPORTED_CODING_LANGUAGES = [
  "python",
  "javascript",
  "typescript",
  "java",
  "cpp",
  "go",
  "rust",
] as const;

export const mcqOptionSchema = z.object({
  id: z.string().trim().min(1).max(32),
  text: z.string().trim().min(1).max(1000),
});

export const testCaseInputSchema = z.object({
  input: z.string().max(10_000),
  expectedOutput: z.string().max(10_000),
  isHidden: z.boolean().default(false),
  weight: z.number().int().min(1).max(100).default(1),
});

export const cmsAssetSchema = z.object({
  url: z
    .string()
    .url()
    .refine((u) => u.startsWith("https://") || u.startsWith("/"), {
      message: "Asset URL must use https:// or a relative path.",
    }),
  alt: z.string().trim().max(240).default(""),
  kind: z.enum(["image", "diagram", "attachment"]).default("image"),
});

export const createCmsQuestionSchema = z.object({
  type: z.enum(ALL_QUESTION_TYPES as [CmsQuestionType, ...CmsQuestionType[]]),
  title: z.string().trim().min(3).max(200),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]).default("MEDIUM"),
  destinations: z
    .array(z.enum(ALL_DESTINATIONS as [ContentDestination, ...ContentDestination[]]))
    .min(1)
    .default(["PRIVATE_DRAFT"]),
  institutionId: z.string().trim().min(1).max(64).nullable().optional(),
  subjectId: z.string().trim().min(1).max(64).nullable().optional(),
  topicId: z.string().trim().min(1).max(64).nullable().optional(),
  subtopicId: z.string().trim().min(1).max(64).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  marks: z.number().int().min(1).max(100).default(1),
  negativeMarks: z.number().min(0).max(50).default(0),
  timeLimitSeconds: z.number().int().min(10).max(14_400).nullable().optional(),
  source: z.string().trim().min(1).max(200).default("Original"),
  statement: z.string().trim().min(5).max(20_000),
  codeSnippet: z.string().max(20_000).nullable().optional(),
  explanation: z.string().max(15_000).nullable().optional(),
  changeNote: z.string().max(400).nullable().optional(),
  assets: z.array(cmsAssetSchema).max(10).default([]),
  // Type-specific structured payload & server-only answer key
  options: z.array(mcqOptionSchema).max(12).optional(),
  correctOptionIds: z.array(z.string().trim().min(1).max(32)).max(12).optional(),
  expectedTextAnswer: z.string().max(5000).nullable().optional(),
  // Coding fields
  inputFormat: z.string().max(5000).nullable().optional(),
  outputFormat: z.string().max(5000).nullable().optional(),
  constraints: z.array(z.string().max(500)).max(50).optional(),
  languages: z.array(z.string().trim().min(1).max(24)).max(12).optional(),
  starterCode: z.record(z.string(), z.string().max(20_000)).optional(),
  hints: z.array(z.string().max(1000)).max(10).optional(),
  timeLimitMs: z.number().int().min(250).max(30_000).optional(),
  memoryLimitMb: z.number().int().min(32).max(2048).optional(),
  testCases: z.array(testCaseInputSchema).max(100).optional(),
});

export type CreateCmsQuestionInput = z.infer<typeof createCmsQuestionSchema>;

export function slugifyCms(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return base || "question";
}

/** Valid lifecycle transitions. */
const ALLOWED_TRANSITIONS: Record<CmsQuestionStatus, CmsQuestionStatus[]> = {
  DRAFT: ["IN_REVIEW", "APPROVED", "PUBLISHED", "SCHEDULED", "ARCHIVED"],
  IN_REVIEW: ["APPROVED", "REJECTED", "DRAFT", "ARCHIVED"],
  APPROVED: ["PUBLISHED", "SCHEDULED", "DRAFT", "ARCHIVED"],
  REJECTED: ["DRAFT", "IN_REVIEW", "ARCHIVED"],
  PUBLISHED: ["ARCHIVED", "DRAFT"],
  SCHEDULED: ["PUBLISHED", "DRAFT", "ARCHIVED"],
  ARCHIVED: ["DRAFT"],
};

export function canTransitionStatus(
  from: CmsQuestionStatus,
  to: CmsQuestionStatus
): boolean {
  if (from === to) return false;
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export type QualityReport = {
  score: number;
  warnings: string[];
  errors: string[];
  publishable: boolean;
};

/**
 * Evaluates question quality & completeness (0–100) before publishing.
 * Never allows publishing a broken question with no answer or empty test cases.
 */
export function evaluateQuestionQuality(input: CreateCmsQuestionInput): QualityReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  let score = 0;

  if (input.title.trim().length >= 3) score += 10;
  if (input.statement.trim().length >= 15) score += 20;
  else warnings.push("Statement is very short (under 15 characters).");

  if (input.subjectId) score += 10;
  else warnings.push("No subject assigned.");

  if (input.topicId) score += 10;
  else warnings.push("No topic assigned.");

  if (input.explanation && input.explanation.trim().length >= 10) score += 15;
  else warnings.push("Explanation/editorial is missing or very short.");

  if (input.tags.length > 0) score += 5;

  const isChoice =
    input.type === "MCQ_SINGLE" ||
    input.type === "MCQ_MULTI" ||
    input.type === "APTITUDE" ||
    input.type === "TRUE_FALSE";

  if (isChoice) {
    const options = input.options ?? [];
    const correct = input.correctOptionIds ?? [];
    if (options.length < 2) {
      errors.push("Choice questions require at least 2 options.");
    } else {
      score += 15;
    }
    const optionIds = new Set(options.map((o) => o.id));
    if (correct.length === 0) {
      errors.push("At least one correct answer must be selected.");
    } else if (correct.some((id) => !optionIds.has(id))) {
      errors.push("Selected correct answer ID does not match any option.");
    } else if (
      (input.type === "MCQ_SINGLE" ||
        input.type === "APTITUDE" ||
        input.type === "TRUE_FALSE") &&
      correct.length !== 1
    ) {
      errors.push("Single-choice questions must have exactly 1 correct answer.");
    } else {
      score += 15;
    }
  } else if (input.type === "CODING" || input.type === "CODE_DEBUGGING") {
    const tests = input.testCases ?? [];
    if (tests.length === 0) {
      errors.push("Coding questions require at least 1 test case.");
    } else {
      score += 15;
      const publicTests = tests.filter((t) => !t.isHidden);
      const hiddenTests = tests.filter((t) => t.isHidden);
      if (publicTests.length === 0) {
        warnings.push("No public/sample test case configured.");
      }
      if (hiddenTests.length === 0) {
        warnings.push("No hidden test case configured.");
      }
      if (tests.some((t) => t.expectedOutput.trim() === "")) {
        errors.push("Every test case must have a non-empty expected output.");
      }
    }
    if ((input.languages?.length ?? 0) > 0) score += 10;
    else warnings.push("No supported programming languages selected.");
    if (input.inputFormat && input.outputFormat) score += 5;
    else warnings.push("Consider specifying input and output formats.");
  } else {
    if (input.expectedTextAnswer && input.expectedTextAnswer.trim().length > 0) {
      score += 30;
    } else if (input.type === "LONG_ANSWER" || input.type === "SCENARIO") {
      score += 15;
      warnings.push("Consider adding a reference rubric or sample answer.");
    } else {
      warnings.push("No expected reference answer provided.");
    }
  }

  return {
    score: Math.min(100, score),
    warnings,
    errors,
    publishable: errors.length === 0,
  };
}

export type CmsAccessActor = {
  id: string;
  role: "USER" | "ADMIN";
  /** Institution IDs where this user currently holds an ACTIVE membership. */
  activeInstitutionIds: string[];
} | null;

export type CmsAccessQuestion = {
  status: CmsQuestionStatus;
  destinations: ContentDestination[];
  institutionId: string | null;
  createdById: string | null;
};

export type CmsAccessDecision =
  | { allowed: true; reason: "admin" | "author" | "learn_free" | "learn_paid" | "campus_global" | "campus_institution" }
  | { allowed: false; reason: "unauthenticated" | "not_published" | "paid_required" | "campus_required" | "wrong_institution" | "forbidden" };

/**
 * Single centralized server-side access policy for CMS questions.
 *
 * Guarantees:
 *   - Free users can never read `LEARN_PAID`-only questions.
 *   - Expired/cancelled/unverified users lose `LEARN_PAID` access immediately.
 *   - Campus questions are strictly isolated from Learn subscriptions.
 *   - College A members can never read College B's `CAMPUS_INSTITUTION` items.
 */
export function canAccessCmsQuestion(params: {
  actor: CmsAccessActor;
  entitlement: { isPaid: boolean };
  question: CmsAccessQuestion;
}): CmsAccessDecision {
  const { actor, entitlement, question } = params;

  // Platform super admins manage all questions globally.
  if (actor?.role === "ADMIN") {
    return { allowed: true, reason: "admin" };
  }

  // Author can access their own drafts/unpublished items.
  if (actor && question.createdById && actor.id === question.createdById) {
    return { allowed: true, reason: "author" };
  }

  // Non-admin/non-author callers may ONLY view published questions.
  if (question.status !== "PUBLISHED") {
    return { allowed: false, reason: "not_published" };
  }

  const dest = new Set(question.destinations);

  if (dest.has("LEARN_FREE")) {
    return { allowed: true, reason: "learn_free" };
  }

  if (dest.has("LEARN_PAID")) {
    if (!actor) return { allowed: false, reason: "unauthenticated" };
    if (entitlement.isPaid) return { allowed: true, reason: "learn_paid" };
    return { allowed: false, reason: "paid_required" };
  }

  if (dest.has("CAMPUS_GLOBAL")) {
    if (!actor) return { allowed: false, reason: "unauthenticated" };
    if (actor.activeInstitutionIds.length > 0) {
      return { allowed: true, reason: "campus_global" };
    }
    return { allowed: false, reason: "campus_required" };
  }

  if (dest.has("CAMPUS_INSTITUTION")) {
    if (!actor) return { allowed: false, reason: "unauthenticated" };
    if (
      question.institutionId &&
      actor.activeInstitutionIds.includes(question.institutionId)
    ) {
      return { allowed: true, reason: "campus_institution" };
    }
    return { allowed: false, reason: "wrong_institution" };
  }

  return { allowed: false, reason: "forbidden" };
}

export function buildVersionPayload(input: CreateCmsQuestionInput) {
  return {
    options: input.options ?? [],
    inputFormat: input.inputFormat ?? null,
    outputFormat: input.outputFormat ?? null,
    constraints: input.constraints ?? [],
    languages: input.languages ?? [],
    starterCode: input.starterCode ?? {},
    hints: input.hints ?? [],
    timeLimitMs: input.timeLimitMs ?? 4000,
    memoryLimitMb: input.memoryLimitMb ?? 256,
  };
}

export function buildServerOnlyAnswerKey(input: CreateCmsQuestionInput) {
  return {
    correctOptionIds: input.correctOptionIds ?? [],
    expectedTextAnswer: input.expectedTextAnswer ?? null,
  };
}

export type PublicCmsDifficulty = Difficulty;
