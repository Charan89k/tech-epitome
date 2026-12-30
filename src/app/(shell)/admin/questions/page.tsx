import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";

import { QuestionCmsNav } from "@/components/admin/question-cms-nav";
import { StatPanel } from "@/components/admin/stat-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type {
  CmsQuestionStatus,
  CmsQuestionType,
  ContentDestination,
  Difficulty,
} from "@/generated/prisma/enums";
import {
  ALL_DESTINATIONS,
  ALL_QUESTION_STATUSES,
  ALL_QUESTION_TYPES,
  DESTINATION_LABELS,
  QUESTION_STATUS_LABELS,
  QUESTION_TYPE_LABELS,
} from "@/lib/cms/questions";
import { getCmsOverview, listAdminCmsQuestions, listTaxonomy } from "@/services/cms-questions";

import { bulkStatusAction } from "./actions";

export const metadata: Metadata = { title: "Question CMS" };
export const dynamic = "force-dynamic";

export default async function AdminQuestionsPage({
  searchParams,
}: PageProps<"/admin/questions">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : undefined;
  const type =
    typeof sp.type === "string" && ALL_QUESTION_TYPES.includes(sp.type as CmsQuestionType)
      ? (sp.type as CmsQuestionType)
      : undefined;
  const difficulty =
    typeof sp.difficulty === "string" && ["EASY", "MEDIUM", "HARD"].includes(sp.difficulty)
      ? (sp.difficulty as Difficulty)
      : undefined;
  const status =
    typeof sp.status === "string" && ALL_QUESTION_STATUSES.includes(sp.status as CmsQuestionStatus)
      ? (sp.status as CmsQuestionStatus)
      : undefined;
  const destination =
    typeof sp.destination === "string" &&
    ALL_DESTINATIONS.includes(sp.destination as ContentDestination)
      ? (sp.destination as ContentDestination)
      : undefined;
  const subjectId = typeof sp.subjectId === "string" && sp.subjectId ? sp.subjectId : undefined;
  const page = Math.max(1, Number.parseInt(String(sp.page ?? "1"), 10) || 1);

  const [overview, list, subjects] = await Promise.all([
    getCmsOverview(),
    listAdminCmsQuestions({ q, type, difficulty, status, destination, subjectId, page }),
    listTaxonomy(),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Centralised Question CMS</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage MCQ, Coding, Aptitude, SQL, and future formats across Learn Free,
            Learn Paid, and Campus from one versioned repository.
          </p>
        </div>
        <Button asChild size="sm">
          <Link href="/admin/questions/new">
            <Plus className="size-4" aria-hidden="true" />
            New question
          </Link>
        </Button>
      </div>

      <QuestionCmsNav />

      {/* Live Overview Metrics */}
      <div className="grid gap-5 lg:grid-cols-2">
        <StatPanel
          id="cms-status"
          title="Question lifecycle"
          stats={[
            { label: "Total", value: overview.total },
            { label: "Published", value: overview.statusCounts.PUBLISHED ?? 0 },
            { label: "Draft", value: overview.statusCounts.DRAFT ?? 0 },
            { label: "In review", value: overview.statusCounts.IN_REVIEW ?? 0 },
            { label: "Archived", value: overview.statusCounts.ARCHIVED ?? 0 },
          ]}
        />
        <StatPanel
          id="cms-destinations"
          title="By destination"
          stats={[
            { label: "Learn Free", value: overview.destinations.learnFree },
            { label: "Learn Paid", value: overview.destinations.learnPaid },
            { label: "Campus Global", value: overview.destinations.campusGlobal },
            { label: "Campus College", value: overview.destinations.campusInstitution },
            { label: "Collections", value: overview.counts.collections },
          ]}
        />
      </div>

      {/* Filters */}
      <form
        method="get"
        action="/admin/questions"
        className="grid gap-2 rounded-xl border border-border bg-card p-3 sm:grid-cols-2 lg:grid-cols-6"
      >
        <div className="relative lg:col-span-2">
          <Search
            className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            name="q"
            defaultValue={q ?? ""}
            placeholder="Search title, code, or tag…"
            className="pl-8"
          />
        </div>
        <NativeSelect name="type" defaultValue={type ?? ""}>
          <option value="">All types</option>
          {ALL_QUESTION_TYPES.map((t) => (
            <option key={t} value={t}>
              {QUESTION_TYPE_LABELS[t]}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect name="difficulty" defaultValue={difficulty ?? ""}>
          <option value="">All difficulties</option>
          <option value="EASY">Easy</option>
          <option value="MEDIUM">Medium</option>
          <option value="HARD">Hard</option>
        </NativeSelect>
        <NativeSelect name="destination" defaultValue={destination ?? ""}>
          <option value="">All destinations</option>
          {ALL_DESTINATIONS.map((d) => (
            <option key={d} value={d}>
              {DESTINATION_LABELS[d]}
            </option>
          ))}
        </NativeSelect>
        <div className="flex gap-2">
          <NativeSelect name="status" defaultValue={status ?? ""} className="flex-1">
            <option value="">All statuses</option>
            {ALL_QUESTION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {QUESTION_STATUS_LABELS[s]}
              </option>
            ))}
          </NativeSelect>
          <Button type="submit" size="sm" variant="secondary">
            Filter
          </Button>
        </div>
        {subjects.length > 0 && (
          <NativeSelect name="subjectId" defaultValue={subjectId ?? ""} className="lg:col-span-2">
            <option value="">All subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </NativeSelect>
        )}
      </form>

      {/* Management Table with Bulk Actions */}
      <form action={bulkStatusAction} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            Showing {list.items.length} of {list.total} question(s) · Page {list.page} of{" "}
            {list.totalPages}
          </span>
          <div className="flex items-center gap-2">
            <NativeSelect name="targetStatus" className="h-8 text-xs">
              <option value="PUBLISHED">Bulk publish</option>
              <option value="ARCHIVED">Bulk archive</option>
              <option value="DRAFT">Move to draft</option>
            </NativeSelect>
            <Button type="submit" size="sm" variant="outline">
              Apply
            </Button>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {list.items.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium">No CMS questions match yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Create a question or use Bulk Imports to add MCQ, Coding, or Aptitude
                questions without code changes.
              </p>
              <Button asChild size="sm" className="mt-4">
                <Link href="/admin/questions/new">Create first question</Link>
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[48rem] text-left text-sm">
                <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="w-8 px-3 py-2.5">
                      <span className="sr-only">Select</span>
                    </th>
                    <th className="px-3 py-2.5 font-medium">Question</th>
                    <th className="px-3 py-2.5 font-medium">Type</th>
                    <th className="px-3 py-2.5 font-medium">Destinations</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-3 py-2.5 font-medium">Quality</th>
                    <th className="px-3 py-2.5 font-medium">Ver.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {list.items.map((item) => (
                    <tr key={item.id} className="hover:bg-accent/25">
                      <td className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          name="ids"
                          value={item.id}
                          aria-label={`Select ${item.title}`}
                        />
                      </td>
                      <td className="max-w-sm px-3 py-2.5">
                        <Link
                          href={`/admin/questions/${item.id}`}
                          className="font-medium hover:text-primary hover:underline"
                        >
                          {item.title}
                        </Link>
                        <p className="font-mono text-[0.65rem] text-muted-foreground">
                          {item.code} · {item.difficulty}
                          {item.topic ? ` · ${item.topic.name}` : ""}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-xs">
                        {QUESTION_TYPE_LABELS[item.type]}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {item.destinations.map((d) => (
                            <Badge key={d} variant="outline" className="text-[0.65rem]">
                              {DESTINATION_LABELS[d]}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge
                          variant={item.status === "PUBLISHED" ? "default" : "outline"}
                        >
                          {QUESTION_STATUS_LABELS[item.status]}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs tabular-nums">
                        {item.completenessScore}%
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs tabular-nums">
                        v{item.currentVersion}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </form>

      {list.totalPages > 1 && (
        <div className="flex items-center justify-end gap-2">
          {page > 1 && (
            <Button asChild size="sm" variant="outline">
              <Link href={`/admin/questions?page=${page - 1}`}>Previous</Link>
            </Button>
          )}
          {page < list.totalPages && (
            <Button asChild size="sm" variant="outline">
              <Link href={`/admin/questions?page=${page + 1}`}>Next</Link>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
