import type { Metadata } from "next";

import { QuestionCmsNav } from "@/components/admin/question-cms-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  ALL_DESTINATIONS,
  DESTINATION_LABELS,
  QUESTION_STATUS_LABELS,
} from "@/lib/cms/questions";
import { listCmsCollections } from "@/services/cms-questions";

import { createCollectionAction } from "../actions";

export const metadata: Metadata = { title: "Question Collections" };
export const dynamic = "force-dynamic";

export default async function AdminQuestionCollectionsPage() {
  const collections = await listCmsCollections();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Question collections</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Group reusable questions into curated or dynamic collections (e.g., Java
          Beginner, Advanced DSA, TCS Placement Prep) without duplicating records.
        </p>
      </div>

      <QuestionCmsNav />

      <form
        action={createCollectionAction}
        className="space-y-4 rounded-xl border border-border bg-card p-5"
      >
        <h3 className="text-sm font-semibold">Create collection</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="col-name" className="text-xs font-medium">
              Collection name
            </label>
            <Input
              id="col-name"
              name="name"
              required
              placeholder="e.g., Rust Systems Fundamentals"
              className="mt-1"
            />
          </div>
          <label className="mt-6 flex items-center gap-2 text-xs">
            <input type="checkbox" name="isDynamic" />
            Dynamic filter-based collection
          </label>
        </div>
        <div>
          <label htmlFor="col-desc" className="text-xs font-medium">
            Description
          </label>
          <Textarea id="col-desc" name="description" rows={2} className="mt-1" />
        </div>
        <div className="flex flex-wrap gap-3">
          {ALL_DESTINATIONS.map((dest) => (
            <label key={dest} className="flex items-center gap-1.5 text-xs">
              <input
                type="checkbox"
                name="destinations"
                value={dest}
                defaultChecked={dest === "LEARN_FREE"}
              />
              {DESTINATION_LABELS[dest]}
            </label>
          ))}
        </div>
        <Button type="submit" size="sm">
          Create collection
        </Button>
      </form>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {collections.length === 0 ? (
          <p className="col-span-full rounded-xl border border-border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
            No collections created yet.
          </p>
        ) : (
          collections.map((col) => (
            <article key={col.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold">{col.name}</h3>
                <Badge variant="outline">{QUESTION_STATUS_LABELS[col.status]}</Badge>
              </div>
              {col.description && (
                <p className="mt-1 text-xs text-muted-foreground">{col.description}</p>
              )}
              <div className="mt-3 flex flex-wrap gap-1">
                {col.destinations.map((d) => (
                  <Badge key={d} variant="outline" className="text-[0.65rem]">
                    {DESTINATION_LABELS[d]}
                  </Badge>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                {col.isDynamic ? "Dynamic rule" : `${col._count.items} question(s)`}
              </p>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
