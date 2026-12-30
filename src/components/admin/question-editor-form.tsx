"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import {
  ALL_DESTINATIONS,
  ALL_QUESTION_TYPES,
  DESTINATION_LABELS,
  QUESTION_TYPE_LABELS,
  SUPPORTED_CODING_LANGUAGES,
} from "@/lib/cms/questions";
import {
  saveCmsQuestionAction,
  type CmsFormState,
} from "@/app/(shell)/admin/questions/actions";

type SubjectOption = {
  id: string;
  name: string;
  topics: { id: string; name: string; parentId: string | null }[];
};

type InstitutionOption = { id: string; name: string };

type InitialQuestion = {
  id: string;
  type: string;
  title: string;
  difficulty: string;
  destinations: string[];
  institutionId: string | null;
  subjectId: string | null;
  topicId: string | null;
  subtopicId: string | null;
  tags: string[];
  marks: number;
  negativeMarks: number;
  timeLimitSeconds: number | null;
  source: string;
  statement: string;
  codeSnippet: string | null;
  explanation: string | null;
  optionLines: string;
  expectedTextAnswer: string | null;
  inputFormat: string | null;
  outputFormat: string | null;
  constraints: string;
  languages: string[];
  hints: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  testCasesJson: string;
};

const INITIAL_STATE: CmsFormState = { ok: false, message: "" };

export function QuestionEditorForm({
  subjects,
  institutions,
  initial,
}: {
  subjects: SubjectOption[];
  institutions: InstitutionOption[];
  initial?: InitialQuestion;
}) {
  const [state, action, pending] = useActionState(saveCmsQuestionAction, INITIAL_STATE);
  const [type, setType] = useState(initial?.type ?? "MCQ_SINGLE");
  const [subjectId, setSubjectId] = useState(initial?.subjectId ?? "");
  const [selectedDestinations, setSelectedDestinations] = useState<string[]>(
    initial?.destinations ?? ["LEARN_FREE"]
  );

  const isChoice =
    type === "MCQ_SINGLE" ||
    type === "MCQ_MULTI" ||
    type === "APTITUDE" ||
    type === "TRUE_FALSE";
  const isCoding = type === "CODING" || type === "CODE_DEBUGGING";

  const activeSubject = subjects.find((s) => s.id === subjectId);
  const topTopics = activeSubject?.topics.filter((t) => !t.parentId) ?? [];

  function toggleDest(dest: string) {
    setSelectedDestinations((prev) =>
      prev.includes(dest) ? prev.filter((d) => d !== dest) : [...prev, dest]
    );
  }

  return (
    <form action={action} className="space-y-6">
      {initial?.id && <input type="hidden" name="questionId" value={initial.id} />}

      {state.message && (
        <div
          role="status"
          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-3 text-sm ${
            state.ok
              ? "border-success/40 bg-success/10 text-success"
              : "border-destructive/40 bg-destructive/10 text-destructive"
          }`}
        >
          <span>{state.message}</span>
          {state.ok && state.questionId && (
            <Link
              href={`/admin/questions/${state.questionId}`}
              className="font-medium underline underline-offset-2"
            >
              Open &amp; publish →
            </Link>
          )}
        </div>
      )}

      {/* Core Metadata */}
      <section className="grid gap-4 rounded-xl border border-border bg-card p-5 sm:grid-cols-2 lg:grid-cols-3">
        <div className="sm:col-span-2 lg:col-span-3">
          <label htmlFor="cms-title" className="text-sm font-medium">
            Question title
          </label>
          <Input
            id="cms-title"
            name="title"
            required
            minLength={3}
            maxLength={200}
            defaultValue={initial?.title ?? ""}
            placeholder="e.g., Reverse a Linked List in Rust"
            className="mt-1"
          />
        </div>

        <div>
          <label htmlFor="cms-type" className="text-sm font-medium">
            Question type
          </label>
          <NativeSelect
            id="cms-type"
            name="type"
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="mt-1"
          >
            {ALL_QUESTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {QUESTION_TYPE_LABELS[t]}
              </option>
            ))}
          </NativeSelect>
        </div>

        <div>
          <label htmlFor="cms-difficulty" className="text-sm font-medium">
            Difficulty
          </label>
          <NativeSelect
            id="cms-difficulty"
            name="difficulty"
            defaultValue={initial?.difficulty ?? "MEDIUM"}
            className="mt-1"
          >
            <option value="EASY">Easy</option>
            <option value="MEDIUM">Medium</option>
            <option value="HARD">Hard</option>
          </NativeSelect>
        </div>

        <div>
          <label htmlFor="cms-source" className="text-sm font-medium">
            Source / licence
          </label>
          <Input
            id="cms-source"
            name="source"
            defaultValue={initial?.source ?? "Original"}
            className="mt-1"
          />
        </div>

        <div>
          <label htmlFor="cms-subject" className="text-sm font-medium">
            Subject
          </label>
          <NativeSelect
            id="cms-subject"
            name="subjectId"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="mt-1"
          >
            <option value="">Unassigned</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </NativeSelect>
        </div>

        <div>
          <label htmlFor="cms-topic" className="text-sm font-medium">
            Topic
          </label>
          <NativeSelect
            id="cms-topic"
            name="topicId"
            defaultValue={initial?.topicId ?? ""}
            className="mt-1"
          >
            <option value="">Unassigned</option>
            {topTopics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </NativeSelect>
        </div>

        <div>
          <label htmlFor="cms-tags" className="text-sm font-medium">
            Tags (comma-separated)
          </label>
          <Input
            id="cms-tags"
            name="tags"
            defaultValue={initial?.tags.join(", ") ?? ""}
            placeholder="arrays, two-pointers, rust"
            className="mt-1"
          />
        </div>

        <div>
          <label htmlFor="cms-marks" className="text-sm font-medium">
            Marks
          </label>
          <Input
            id="cms-marks"
            name="marks"
            type="number"
            min={1}
            max={100}
            defaultValue={initial?.marks ?? 1}
            className="mt-1 tabular-nums"
          />
        </div>

        <div>
          <label htmlFor="cms-neg" className="text-sm font-medium">
            Negative marks
          </label>
          <Input
            id="cms-neg"
            name="negativeMarks"
            type="number"
            step="0.25"
            min={0}
            max={50}
            defaultValue={initial?.negativeMarks ?? 0}
            className="mt-1 tabular-nums"
          />
        </div>

        <div>
          <label htmlFor="cms-time" className="text-sm font-medium">
            Time limit (seconds, optional)
          </label>
          <Input
            id="cms-time"
            name="timeLimitSeconds"
            type="number"
            min={10}
            max={14400}
            defaultValue={initial?.timeLimitSeconds ?? ""}
            className="mt-1 tabular-nums"
          />
        </div>
      </section>

      {/* Destinations & Access Control */}
      <section className="space-y-3 rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold">Access destinations</h2>
        <p className="text-xs text-muted-foreground">
          Choose explicitly where this question can appear once published. A question
          is never visible to all audiences unless you select them.
        </p>
        <div className="flex flex-wrap gap-3">
          {ALL_DESTINATIONS.map((dest) => (
            <label
              key={dest}
              className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-xs font-medium"
            >
              <input
                type="checkbox"
                name="destinations"
                value={dest}
                checked={selectedDestinations.includes(dest)}
                onChange={() => toggleDest(dest)}
              />
              {DESTINATION_LABELS[dest]}
            </label>
          ))}
        </div>

        {selectedDestinations.includes("CAMPUS_INSTITUTION") && (
          <div className="max-w-sm pt-2">
            <label htmlFor="cms-inst" className="text-xs font-medium">
              Owning institution (required for Campus College)
            </label>
            <NativeSelect
              id="cms-inst"
              name="institutionId"
              defaultValue={initial?.institutionId ?? ""}
              required
              className="mt-1"
            >
              <option value="">Select college…</option>
              {institutions.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
      </section>

      {/* Statement & Optional Code Snippet */}
      <section className="space-y-4 rounded-xl border border-border bg-card p-5">
        <div>
          <label htmlFor="cms-statement" className="text-sm font-medium">
            Problem statement (Markdown supported)
          </label>
          <Textarea
            id="cms-statement"
            name="statement"
            required
            rows={5}
            defaultValue={initial?.statement ?? ""}
            className="mt-1"
          />
        </div>
        <div>
          <label htmlFor="cms-code" className="text-sm font-medium">
            Code snippet (optional)
          </label>
          <Textarea
            id="cms-code"
            name="codeSnippet"
            rows={4}
            defaultValue={initial?.codeSnippet ?? ""}
            className="mt-1 font-mono text-xs"
          />
        </div>
      </section>

      {/* Type-Specific Builder */}
      {isChoice && (
        <section className="space-y-3 rounded-xl border border-border bg-card p-5">
          <h2 className="text-sm font-semibold">Answer options</h2>
          <p className="text-xs text-muted-foreground">
            One option per line. Prefix correct option(s) with{" "}
            <code className="font-mono">*</code>.
          </p>
          <Textarea
            name="optionLines"
            rows={5}
            defaultValue={initial?.optionLines ?? ""}
            placeholder={"O(1)\n* O(log n)\nO(n)\nO(n log n)"}
            className="font-mono text-xs"
          />
        </section>
      )}

      {isCoding && (
        <section className="space-y-4 rounded-xl border border-border bg-card p-5">
          <h2 className="text-sm font-semibold">Coding problem details</h2>
          <div className="flex flex-wrap gap-3">
            {SUPPORTED_CODING_LANGUAGES.map((lang) => (
              <label key={lang} className="flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  name="languages"
                  value={lang}
                  defaultChecked={initial?.languages.includes(lang) ?? (lang === "python" || lang === "javascript")}
                />
                {lang}
              </label>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cms-in" className="text-xs font-medium">
                Input format
              </label>
              <Textarea
                id="cms-in"
                name="inputFormat"
                rows={2}
                defaultValue={initial?.inputFormat ?? ""}
                className="mt-1 text-xs"
              />
            </div>
            <div>
              <label htmlFor="cms-out" className="text-xs font-medium">
                Output format
              </label>
              <Textarea
                id="cms-out"
                name="outputFormat"
                rows={2}
                defaultValue={initial?.outputFormat ?? ""}
                className="mt-1 text-xs"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cms-constraints" className="text-xs font-medium">
                Constraints (one per line)
              </label>
              <Textarea
                id="cms-constraints"
                name="constraints"
                rows={3}
                defaultValue={initial?.constraints ?? ""}
                className="mt-1 font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="cms-hints" className="text-xs font-medium">
                Progressive hints (one per line)
              </label>
              <Textarea
                id="cms-hints"
                name="hints"
                rows={3}
                defaultValue={initial?.hints ?? ""}
                className="mt-1 text-xs"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cms-tlim" className="text-xs font-medium">
                Execution time limit (ms)
              </label>
              <Input
                id="cms-tlim"
                name="timeLimitMs"
                type="number"
                defaultValue={initial?.timeLimitMs ?? 4000}
                className="mt-1 tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="cms-mlim" className="text-xs font-medium">
                Memory limit (MB)
              </label>
              <Input
                id="cms-mlim"
                name="memoryLimitMb"
                type="number"
                defaultValue={initial?.memoryLimitMb ?? 256}
                className="mt-1 tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cms-tests" className="text-xs font-medium">
              Test cases JSON (public + hidden — hidden cases are NEVER exposed to students)
            </label>
            <Textarea
              id="cms-tests"
              name="testCasesJson"
              rows={6}
              defaultValue={
                initial?.testCasesJson ??
                JSON.stringify(
                  [
                    { input: "1 2", expectedOutput: "3", isHidden: false, weight: 1 },
                    { input: "10 20", expectedOutput: "30", isHidden: true, weight: 2 },
                  ],
                  null,
                  2
                )
              }
              className="mt-1 font-mono text-xs"
            />
          </div>
        </section>
      )}

      {!isChoice && !isCoding && (
        <section className="space-y-3 rounded-xl border border-border bg-card p-5">
          <label htmlFor="cms-expected" className="text-sm font-medium">
            Reference answer / grading rubric (server-only)
          </label>
          <Textarea
            id="cms-expected"
            name="expectedTextAnswer"
            rows={4}
            defaultValue={initial?.expectedTextAnswer ?? ""}
          />
        </section>
      )}

      {/* Explanation & Version Note */}
      <section className="grid gap-4 rounded-xl border border-border bg-card p-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="cms-explanation" className="text-sm font-medium">
            Explanation / editorial (shown only after submission or review)
          </label>
          <Textarea
            id="cms-explanation"
            name="explanation"
            rows={4}
            defaultValue={initial?.explanation ?? ""}
            className="mt-1"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="cms-note" className="text-xs font-medium">
            Version change note (optional)
          </label>
          <Input
            id="cms-note"
            name="changeNote"
            placeholder="e.g., Clarified constraints and added edge-case test"
            className="mt-1"
          />
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {initial?.id ? "Save new version" : "Save draft"}
        </Button>
        <Button asChild type="button" variant="outline">
          <Link href="/admin/questions">Back to questions</Link>
        </Button>
      </div>
    </form>
  );
}
