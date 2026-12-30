import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";

import { QuestionCmsNav } from "@/components/admin/question-cms-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { listCmsImportJobs } from "@/services/cms-questions";

import { runBulkImportAction } from "../actions";

export const metadata: Metadata = { title: "Bulk Question Imports" };
export const dynamic = "force-dynamic";

export default async function AdminQuestionImportsPage({
  searchParams,
}: PageProps<"/admin/questions/imports">) {
  const sp = await searchParams;
  const jobs = await listCmsImportJobs();
  const hasSummary = typeof sp.done === "string";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Bulk imports</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Import CSV (MCQ / Aptitude / True-False) or JSON (Coding / all types).
            Duplicates are flagged and invalid rows are reported — imported questions
            always land as <strong>Draft</strong> for human review.
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href="/api/cms/templates/csv" prefetch={false}>
              <Download className="size-3.5" aria-hidden="true" />
              CSV template
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/api/cms/templates/json" prefetch={false}>
              <Download className="size-3.5" aria-hidden="true" />
              JSON template
            </Link>
          </Button>
        </div>
      </div>

      <QuestionCmsNav />

      {hasSummary && (
        <div
          role="status"
          className="rounded-lg border border-border bg-card px-4 py-3 text-sm"
        >
          Import finished: <strong>{String(sp.done)}</strong> created as Draft,{" "}
          <strong>{String(sp.dup ?? "0")}</strong> duplicate(s),{" "}
          <strong>{String(sp.fail ?? "0")}</strong> failed validation.
        </div>
      )}

      <form
        action={runBulkImportAction}
        className="space-y-4 rounded-xl border border-border bg-card p-5"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="imp-fmt" className="text-xs font-medium">
              Format
            </label>
            <NativeSelect id="imp-fmt" name="format" defaultValue="csv" className="mt-1">
              <option value="csv">CSV (MCQ / Aptitude)</option>
              <option value="json">JSON (Coding / All types)</option>
            </NativeSelect>
          </div>
          <div>
            <label htmlFor="imp-file" className="text-xs font-medium">
              Label / filename
            </label>
            <Input
              id="imp-file"
              name="filename"
              defaultValue="batch-import"
              className="mt-1"
            />
          </div>
        </div>
        <div>
          <label htmlFor="imp-payload" className="text-xs font-medium">
            Paste CSV or JSON payload
          </label>
          <Textarea
            id="imp-payload"
            name="payload"
            required
            rows={10}
            placeholder="Download a template above to see exact column names and JSON schema…"
            className="mt-1 font-mono text-xs"
          />
        </div>
        <Button type="submit">Validate &amp; import drafts</Button>
      </form>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-3.5">
          <h3 className="text-sm font-semibold">Import history</h3>
        </div>
        {jobs.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            No bulk imports run yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">File</th>
                  <th className="px-4 py-2.5">Format</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Created</th>
                  <th className="px-4 py-2.5">Duplicates</th>
                  <th className="px-4 py-2.5">Failed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {jobs.map((job) => (
                  <tr key={job.id}>
                    <td className="px-4 py-2.5 font-medium">{job.filename}</td>
                    <td className="px-4 py-2.5 uppercase">{job.format}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant="outline">{job.status}</Badge>
                    </td>
                    <td className="px-4 py-2.5 tabular-nums">{job.successCount}</td>
                    <td className="px-4 py-2.5 tabular-nums">{job.duplicateCount}</td>
                    <td className="px-4 py-2.5 tabular-nums">{job.failedCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
