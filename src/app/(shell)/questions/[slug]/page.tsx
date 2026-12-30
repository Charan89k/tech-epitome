import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/session";
import { QUESTION_TYPE_LABELS } from "@/lib/cms/questions";
import {
  CmsQuestionError,
  getSafeCmsQuestionForViewer,
} from "@/services/cms-questions";

export const metadata: Metadata = { title: "Question" };
export const dynamic = "force-dynamic";

export default async function LearnQuestionDetailPage({
  params,
}: PageProps<"/questions/[slug]">) {
  const { slug } = await params;
  const user = await getCurrentUser();

  let question;
  let errorCode: string | null = null;
  let errorMessage: string | null = null;
  try {
    question = await getSafeCmsQuestionForViewer({ user, questionIdOrSlug: slug });
  } catch (err) {
    if (err instanceof CmsQuestionError) {
      errorCode = err.code;
      errorMessage = err.message;
    } else {
      throw err;
    }
  }

  if (!question) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <Lock className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
        <h1 className="mt-4 text-2xl font-semibold">
          {errorCode === "forbidden" ? "Access restricted" : "Question unavailable"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">{errorMessage}</p>
        <div className="mt-6 flex justify-center gap-3">
          <Button asChild variant="outline">
            <Link href="/questions">Back to questions</Link>
          </Button>
          {errorCode === "forbidden" && (
            <Button asChild>
              <Link href="/pricing">View Learn Pro</Link>
            </Button>
          )}
        </div>
      </div>
    );
  }

  const payload = (question.payload ?? {}) as {
    options?: { id: string; text: string }[];
    inputFormat?: string | null;
    outputFormat?: string | null;
    constraints?: string[];
    languages?: string[];
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <Link
        href="/questions"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to questions
      </Link>

      <header className="space-y-2 border-b border-border pb-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">{QUESTION_TYPE_LABELS[question.type]}</Badge>
          <Badge variant="outline">{question.difficulty}</Badge>
          <Badge variant="outline">{question.marks} mark(s)</Badge>
          {question.negativeMarks > 0 && (
            <Badge variant="outline">−{question.negativeMarks} negative</Badge>
          )}
        </div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{question.title}</h1>
        <p className="font-mono text-xs text-muted-foreground">
          {question.code}
          {question.subject ? ` · ${question.subject}` : ""}
          {question.topic ? ` / ${question.topic}` : ""}
        </p>
      </header>

      <section className="mt-6 space-y-4">
        <div className="rounded-xl border border-border bg-card p-5 text-sm leading-relaxed whitespace-pre-wrap">
          {question.statement}
        </div>

        {question.codeSnippet && (
          <pre className="overflow-x-auto rounded-xl border border-border bg-muted/40 p-4 font-mono text-xs">
            <code>{question.codeSnippet}</code>
          </pre>
        )}

        {(payload.options?.length ?? 0) > 0 && (
          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="text-sm font-semibold">Options</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {payload.options!.map((opt) => (
                <li
                  key={opt.id}
                  className="flex gap-3 rounded-lg border border-border px-3 py-2"
                >
                  <span className="font-mono font-semibold text-muted-foreground">
                    {opt.id}
                  </span>
                  <span>{opt.text}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(payload.inputFormat || payload.outputFormat) && (
          <div className="grid gap-4 sm:grid-cols-2">
            {payload.inputFormat && (
              <div className="rounded-xl border border-border bg-card p-4 text-sm">
                <h2 className="text-xs font-semibold uppercase text-muted-foreground">
                  Input format
                </h2>
                <p className="mt-1.5 whitespace-pre-wrap">{payload.inputFormat}</p>
              </div>
            )}
            {payload.outputFormat && (
              <div className="rounded-xl border border-border bg-card p-4 text-sm">
                <h2 className="text-xs font-semibold uppercase text-muted-foreground">
                  Output format
                </h2>
                <p className="mt-1.5 whitespace-pre-wrap">{payload.outputFormat}</p>
              </div>
            )}
          </div>
        )}

        {(payload.constraints?.length ?? 0) > 0 && (
          <div className="rounded-xl border border-border bg-card p-4 text-sm">
            <h2 className="text-xs font-semibold uppercase text-muted-foreground">
              Constraints
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 font-mono text-xs">
              {payload.constraints!.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        )}

        {question.sampleTestCases.length > 0 && (
          <section className="space-y-3 rounded-xl border border-border bg-card p-5">
            <h2 className="text-sm font-semibold">Sample test cases</h2>
            {question.sampleTestCases.map((tc, i) => (
              <div key={tc.id} className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-2">
                <div>
                  <p className="text-[0.65rem] font-semibold uppercase text-muted-foreground">
                    Input #{i + 1}
                  </p>
                  <pre className="mt-1 font-mono text-xs whitespace-pre-wrap">{tc.input}</pre>
                </div>
                <div>
                  <p className="text-[0.65rem] font-semibold uppercase text-muted-foreground">
                    Expected output #{i + 1}
                  </p>
                  <pre className="mt-1 font-mono text-xs whitespace-pre-wrap">
                    {tc.expectedOutput}
                  </pre>
                </div>
              </div>
            ))}
          </section>
        )}
      </section>
    </div>
  );
}
