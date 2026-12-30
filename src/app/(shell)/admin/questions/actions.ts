"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { CmsQuestionStatus, ContentDestination } from "@/generated/prisma/enums";
import { requireAdminOrThrow } from "@/lib/auth/session";
import { createCmsQuestionSchema } from "@/lib/cms/questions";
import {
  CmsQuestionError,
  bulkUpdateCmsQuestionStatus,
  createCmsCollection,
  createCmsQuestion,
  runCmsBulkImport,
  transitionCmsQuestionStatus,
  updateCmsQuestionVersion,
  upsertCmsSubject,
  upsertCmsTopic,
} from "@/services/cms-questions";

export type CmsFormState = {
  ok: boolean;
  message: string;
  questionId?: string;
};

function parseLines(raw: FormDataEntryValue | null): string[] {
  return String(raw ?? "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseTestCases(raw: FormDataEntryValue | null) {
  const text = String(raw ?? "").trim();
  if (!text) return undefined;
  try {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export async function saveCmsQuestionAction(
  _prev: CmsFormState,
  formData: FormData
): Promise<CmsFormState> {
  const admin = await requireAdminOrThrow();
  const questionId = String(formData.get("questionId") ?? "").trim() || null;

  const optionLines = parseLines(formData.get("optionLines"));
  const options = optionLines.map((line, i) => ({
    id: String.fromCharCode(65 + i),
    text: line.replace(/^\*\s*/, ""),
  }));
  const markedCorrect = optionLines
    .map((line, i) => (line.startsWith("*") ? String.fromCharCode(65 + i) : null))
    .filter((id): id is string => Boolean(id));

  const destinations = formData.getAll("destinations").map(String) as ContentDestination[];
  const languages = formData.getAll("languages").map(String).filter(Boolean);
  const tags = String(formData.get("tags") ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  const rawPayload = {
    type: String(formData.get("type") ?? "MCQ_SINGLE"),
    title: String(formData.get("title") ?? ""),
    difficulty: String(formData.get("difficulty") ?? "MEDIUM"),
    destinations: destinations.length > 0 ? destinations : ["PRIVATE_DRAFT"],
    institutionId: String(formData.get("institutionId") ?? "").trim() || null,
    subjectId: String(formData.get("subjectId") ?? "").trim() || null,
    topicId: String(formData.get("topicId") ?? "").trim() || null,
    subtopicId: String(formData.get("subtopicId") ?? "").trim() || null,
    tags,
    marks: Number.parseInt(String(formData.get("marks") ?? "1"), 10) || 1,
    negativeMarks: Number.parseFloat(String(formData.get("negativeMarks") ?? "0")) || 0,
    timeLimitSeconds: String(formData.get("timeLimitSeconds") ?? "").trim()
      ? Number.parseInt(String(formData.get("timeLimitSeconds")), 10)
      : null,
    source: String(formData.get("source") ?? "Original"),
    statement: String(formData.get("statement") ?? ""),
    codeSnippet: String(formData.get("codeSnippet") ?? "").trim() || null,
    explanation: String(formData.get("explanation") ?? "").trim() || null,
    changeNote: String(formData.get("changeNote") ?? "").trim() || null,
    assets: [],
    options: options.length > 0 ? options : undefined,
    correctOptionIds: markedCorrect.length > 0 ? markedCorrect : undefined,
    expectedTextAnswer: String(formData.get("expectedTextAnswer") ?? "").trim() || null,
    inputFormat: String(formData.get("inputFormat") ?? "").trim() || null,
    outputFormat: String(formData.get("outputFormat") ?? "").trim() || null,
    constraints: parseLines(formData.get("constraints")),
    languages,
    hints: parseLines(formData.get("hints")),
    timeLimitMs: Number.parseInt(String(formData.get("timeLimitMs") ?? "4000"), 10) || 4000,
    memoryLimitMb: Number.parseInt(String(formData.get("memoryLimitMb") ?? "256"), 10) || 256,
    testCases: parseTestCases(formData.get("testCasesJson")),
  };

  const parsed = createCmsQuestionSchema.safeParse(rawPayload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(" · "),
    };
  }

  try {
    const result = questionId
      ? await updateCmsQuestionVersion(admin, questionId, parsed.data)
      : await createCmsQuestion(admin, parsed.data);

    revalidatePath("/admin/questions");
    revalidatePath(`/admin/questions/${result.question.id}`);

    const warnText =
      result.quality.warnings.length > 0
        ? ` (Quality ${result.quality.score}/100 · ${result.quality.warnings.length} warning(s))`
        : ` (Quality ${result.quality.score}/100)`;

    return {
      ok: true,
      questionId: result.question.id,
      message: questionId
        ? `Saved v${result.question.currentVersion}${warnText}.`
        : `Draft ${result.question.code} created${warnText}.`,
    };
  } catch (err) {
    if (err instanceof CmsQuestionError) {
      return { ok: false, message: err.message };
    }
    return { ok: false, message: "Failed to save question." };
  }
}

export async function transitionStatusAction(
  questionId: string,
  targetStatus: CmsQuestionStatus
): Promise<void> {
  const admin = await requireAdminOrThrow();
  await transitionCmsQuestionStatus(admin, questionId, targetStatus);
  revalidatePath("/admin/questions");
  revalidatePath(`/admin/questions/${questionId}`);
}

export async function bulkStatusAction(formData: FormData): Promise<void> {
  const admin = await requireAdminOrThrow();
  const ids = formData.getAll("ids").map(String).filter(Boolean);
  const target = String(formData.get("targetStatus") ?? "ARCHIVED") as
    | "PUBLISHED"
    | "ARCHIVED"
    | "DRAFT";
  if (ids.length > 0) {
    await bulkUpdateCmsQuestionStatus(admin, ids, target);
    revalidatePath("/admin/questions");
  }
}

export async function createSubjectAction(formData: FormData): Promise<void> {
  const admin = await requireAdminOrThrow();
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  if (!name) return;
  await upsertCmsSubject(admin, { name, description, active: true });
  revalidatePath("/admin/questions/taxonomy");
}

export async function createTopicAction(formData: FormData): Promise<void> {
  const admin = await requireAdminOrThrow();
  const subjectId = String(formData.get("subjectId") ?? "").trim();
  const parentId = String(formData.get("parentId") ?? "").trim() || null;
  const name = String(formData.get("name") ?? "").trim();
  if (!subjectId || !name) return;
  await upsertCmsTopic(admin, { subjectId, parentId, name, active: true });
  revalidatePath("/admin/questions/taxonomy");
}

export async function toggleSubjectActiveAction(id: string, name: string, active: boolean) {
  const admin = await requireAdminOrThrow();
  await upsertCmsSubject(admin, { id, name, active });
  revalidatePath("/admin/questions/taxonomy");
}

export async function createCollectionAction(formData: FormData): Promise<void> {
  const admin = await requireAdminOrThrow();
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  const destinations = formData.getAll("destinations").map(String) as ContentDestination[];
  if (!name) return;
  await createCmsCollection(admin, {
    name,
    description,
    destinations: destinations.length > 0 ? destinations : ["PRIVATE_DRAFT"],
    isDynamic: formData.get("isDynamic") === "on",
  });
  revalidatePath("/admin/questions/collections");
}

export async function runBulkImportAction(formData: FormData): Promise<void> {
  const admin = await requireAdminOrThrow();
  const format = String(formData.get("format") ?? "csv") === "json" ? "json" : "csv";
  const raw = String(formData.get("payload") ?? "");
  const filename = String(formData.get("filename") ?? `paste.${format}`);
  if (!raw.trim()) return;
  const { job } = await runCmsBulkImport(admin, { format, filename, raw });
  revalidatePath("/admin/questions/imports");
  revalidatePath("/admin/questions");
  redirect(
    `/admin/questions/imports?done=${job.successCount}&dup=${job.duplicateCount}&fail=${job.failedCount}`
  );
}
