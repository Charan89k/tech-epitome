import type { Metadata } from "next";

import { QuestionCmsNav } from "@/components/admin/question-cms-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { listTaxonomy } from "@/services/cms-questions";

import {
  createSubjectAction,
  createTopicAction,
  toggleSubjectActiveAction,
} from "../actions";

export const metadata: Metadata = { title: "Topics & Categories" };
export const dynamic = "force-dynamic";

export default async function AdminQuestionTaxonomyPage() {
  const subjects = await listTaxonomy();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Topics &amp; categories</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage Subject → Topic → Subtopic hierarchy without code changes. Subjects
          and topics deactivate safely rather than deleting referenced questions.
        </p>
      </div>

      <QuestionCmsNav />

      <div className="grid gap-4 lg:grid-cols-2">
        <form
          action={createSubjectAction}
          className="space-y-3 rounded-xl border border-border bg-card p-5"
        >
          <h3 className="text-sm font-semibold">Add subject</h3>
          <Input name="name" required placeholder="e.g., Operating Systems" />
          <Input name="description" placeholder="Short description (optional)" />
          <Button type="submit" size="sm">
            Create subject
          </Button>
        </form>

        <form
          action={createTopicAction}
          className="space-y-3 rounded-xl border border-border bg-card p-5"
        >
          <h3 className="text-sm font-semibold">Add topic or subtopic</h3>
          <NativeSelect name="subjectId" required>
            <option value="">Select subject…</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </NativeSelect>
          <Input name="name" required placeholder="e.g., Concurrency & Mutexes" />
          <Button type="submit" size="sm">
            Create topic
          </Button>
        </form>
      </div>

      <div className="space-y-4">
        {subjects.map((subject) => (
          <section
            key={subject.id}
            className="rounded-xl border border-border bg-card p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold">
                  {subject.name}{" "}
                  {!subject.active && (
                    <Badge variant="outline" className="ml-2 text-xs">
                      Inactive
                    </Badge>
                  )}
                </h3>
                {subject.description && (
                  <p className="text-xs text-muted-foreground">{subject.description}</p>
                )}
              </div>
              <form
                action={toggleSubjectActiveAction.bind(
                  null,
                  subject.id,
                  subject.name,
                  !subject.active
                )}
              >
                <Button type="submit" size="sm" variant="outline">
                  {subject.active ? "Deactivate" : "Reactivate"}
                </Button>
              </form>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {subject.topics.map((topic) => (
                <Badge key={topic.id} variant="outline" className="text-xs">
                  {topic.name} ({topic._count.topicQuestions + topic._count.subtopicQuestions})
                </Badge>
              ))}
              {subject.topics.length === 0 && (
                <p className="text-xs text-muted-foreground">No topics yet.</p>
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
