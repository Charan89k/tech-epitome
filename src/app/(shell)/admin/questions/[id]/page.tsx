import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { QuestionCmsNav } from "@/components/admin/question-cms-nav";
import { QuestionEditorForm } from "@/components/admin/question-editor-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/db";
import {
  DESTINATION_LABELS,
  QUESTION_STATUS_LABELS,
  QUESTION_TYPE_LABELS,
} from "@/lib/cms/questions";
import { getAdminCmsQuestion, listTaxonomy } from "@/services/cms-questions";

import { transitionStatusAction } from "../actions";

export const metadata: Metadata = { title: "Edit Question" };
export const dynamic = "force-dynamic";

export default async function EditCmsQuestionPage({
  params,
}: PageProps<"/admin/questions/[id]">) {
  const { id } = await params;
  const [question, subjects, institutions] = await Promise.all([
    getAdminCmsQuestion(id),
    listTaxonomy(),
    prisma.institution.findMany({
      where: { status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  if (!question) notFound();
  const latest = question.versions[0];
  const payload = (latest?.payload ?? {}) as {
    options?: { id: string; text: string }[];
    inputFormat?: string | null;
    outputFormat?: string | null;
    constraints?: string[];
    languages?: string[];
    hints?: string[];
    timeLimitMs?: number;
    memoryLimitMb?: number;
  };
  const answerKey = (latest?.answerKey ?? {}) as {
    correctOptionIds?: string[];
    expectedTextAnswer?: string | null;
  };
  const correctSet = new Set(answerKey.correctOptionIds ?? []);
  const optionLines = (payload.options ?? [])
    .map((o) => `${correctSet.has(o.id) ? "* " : ""}${o.text}`)
    .join("\n");
  const latestTests = question.testCases.filter(
    (tc) => tc.version === (latest?.version ?? question.currentVersion)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-muted-foreground">
            {question.code} · {QUESTION_TYPE_LABELS[question.type]} · v
            {question.currentVersion}
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight">{question.title}</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge variant={question.status === "PUBLISHED" ? "default" : "outline"}>
              {QUESTION_STATUS_LABELS[question.status]}
            </Badge>
            <Badge variant="outline">Quality {question.completenessScore}%</Badge>
            {question.destinations.map((d) => (
              <Badge key={d} variant="outline">
                {DESTINATION_LABELS[d]}
              </Badge>
            ))}
          </div>
        </div>

        {/* Lifecycle Controls */}
        <div className="flex flex-wrap gap-2">
          {question.status === "DRAFT" && (
            <form action={transitionStatusAction.bind(null, question.id, "IN_REVIEW")}>
              <Button type="submit" size="sm" variant="outline">
                Submit for review
              </Button>
            </form>
          )}
          {question.status === "IN_REVIEW" && (
            <>
              <form action={transitionStatusAction.bind(null, question.id, "APPROVED")}>
                <Button type="submit" size="sm" variant="outline">
                  Approve
                </Button>
              </form>
              <form action={transitionStatusAction.bind(null, question.id, "REJECTED")}>
                <Button type="submit" size="sm" variant="ghost">
                  Reject
                </Button>
              </form>
            </>
          )}
          {["DRAFT", "APPROVED", "SCHEDULED"].includes(question.status) && (
            <form action={transitionStatusAction.bind(null, question.id, "PUBLISHED")}>
              <Button type="submit" size="sm">
                Publish
              </Button>
            </form>
          )}
          {question.status !== "ARCHIVED" ? (
            <form action={transitionStatusAction.bind(null, question.id, "ARCHIVED")}>
              <Button type="submit" size="sm" variant="outline">
                Archive
              </Button>
            </form>
          ) : (
            <form action={transitionStatusAction.bind(null, question.id, "DRAFT")}>
              <Button type="submit" size="sm" variant="outline">
                Restore to draft
              </Button>
            </form>
          )}
        </div>
      </div>

      <QuestionCmsNav />

      <QuestionEditorForm
        subjects={subjects}
        institutions={institutions}
        initial={{
          id: question.id,
          type: question.type,
          title: question.title,
          difficulty: question.difficulty,
          destinations: question.destinations,
          institutionId: question.institutionId,
          subjectId: question.subjectId,
          topicId: question.topicId,
          subtopicId: question.subtopicId,
          tags: question.tags,
          marks: question.marks,
          negativeMarks: question.negativeMarks,
          timeLimitSeconds: question.timeLimitSeconds,
          source: question.source,
          statement: latest?.statement ?? "",
          codeSnippet: latest?.codeSnippet ?? null,
          explanation: latest?.explanation ?? null,
          optionLines,
          expectedTextAnswer: answerKey.expectedTextAnswer ?? null,
          inputFormat: payload.inputFormat ?? null,
          outputFormat: payload.outputFormat ?? null,
          constraints: (payload.constraints ?? []).join("\n"),
          languages: payload.languages ?? [],
          hints: (payload.hints ?? []).join("\n"),
          timeLimitMs: payload.timeLimitMs ?? 4000,
          memoryLimitMb: payload.memoryLimitMb ?? 256,
          testCasesJson: JSON.stringify(
            latestTests.map((t) => ({
              input: t.input,
              expectedOutput: t.expectedOutput,
              isHidden: t.isHidden,
              weight: t.weight,
            })),
            null,
            2
          ),
        }}
      />

      {/* Immutable Version History */}
      <section className="rounded-xl border border-border bg-card p-5">
        <h3 className="text-base font-semibold">Version history</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Every save creates an immutable snapshot so published exams and historical
          submissions are never altered retroactively.
        </p>
        <ul className="mt-4 divide-y divide-border text-xs">
          {question.versions.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <span className="font-mono font-semibold">v{v.version}</span>
                {question.publishedVersion === v.version && (
                  <Badge className="ml-2 text-[0.65rem]">Live</Badge>
                )}
                <span className="ml-2 text-muted-foreground">
                  {v.changeNote ?? "Saved version"}
                </span>
              </div>
              <span className="text-muted-foreground">
                Quality {v.completenessScore}% ·{" "}
                {new Intl.DateTimeFormat("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                }).format(v.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
