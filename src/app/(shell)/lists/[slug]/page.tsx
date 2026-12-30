import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Circle,
  CircleDashed,
  Copy,
  Globe,
  Lock,
  Trash2,
} from "lucide-react";

import { DifficultyBadge } from "@/components/common/difficulty-badge";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getCurrentUser } from "@/lib/auth/session";
import { getProblemListBySlug } from "@/services/problem-lists";
import { route } from "@/lib/utils";

import {
  deleteListAction,
  duplicateListAction,
  removeItemFromListAction,
  reorderItemAction,
  updateListAction,
} from "../actions";

export const metadata: Metadata = { title: "Question List" };
export const dynamic = "force-dynamic";

export default async function ProblemListDetailPage({
  params,
}: PageProps<"/lists/[slug]">) {
  const { slug } = await params;
  const user = await getCurrentUser();
  const list = await getProblemListBySlug(slug, user?.id);
  if (!list) notFound();

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <Link
        href="/lists"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to lists
      </Link>

      <PageHeader
        title={list.title}
        description={list.description ?? undefined}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="gap-1">
              {list.isPublic ? (
                <>
                  <Globe className="size-3.5" aria-hidden="true" /> Public
                </>
              ) : (
                <>
                  <Lock className="size-3.5" aria-hidden="true" /> Private
                </>
              )}
            </Badge>
            {user && !list.isOwner && (
              <form action={duplicateListAction.bind(null, list.slug)}>
                <Button type="submit" size="sm" variant="outline" className="gap-1.5">
                  <Copy className="size-3.5" aria-hidden="true" />
                  Duplicate to my lists
                </Button>
              </form>
            )}
          </div>
        }
      />

      {/* Progress summary */}
      <div className="mt-6 rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>
            <strong>{list.progress.solved}</strong> of{" "}
            <strong>{list.progress.total}</strong> solved
            {list.progress.attempted > 0 && (
              <span className="ml-2 text-muted-foreground">
                · {list.progress.attempted} attempted
              </span>
            )}
          </span>
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {list.progress.percent}%
          </span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${list.progress.percent}%` }}
          />
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {/* Items */}
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {list.items.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-muted-foreground">
              This list has no problems yet. Open any problem and click{" "}
              <strong className="text-foreground">Save to list</strong>.
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {list.items.map((item, idx) => (
                <li
                  key={item.problemId}
                  className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap"
                >
                  {item.status === "SOLVED" ? (
                    <CheckCircle2 className="size-4 shrink-0 text-success" aria-label="Solved" />
                  ) : item.status === "ATTEMPTED" ? (
                    <CircleDashed className="size-4 shrink-0 text-warning" aria-label="Attempted" />
                  ) : (
                    <Circle className="size-4 shrink-0 text-muted-foreground/35" aria-label="Unsolved" />
                  )}

                  <span className="w-8 shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                    {item.number}
                  </span>

                  <Link
                    href={route(`/problems/${item.slug}`)}
                    className="min-w-0 flex-1 truncate text-sm font-medium hover:text-primary"
                  >
                    {item.title}
                  </Link>

                  <DifficultyBadge difficulty={item.difficulty} />

                  {list.isOwner && (
                    <div className="flex items-center gap-1">
                      <form
                        action={reorderItemAction.bind(
                          null,
                          list.id,
                          list.slug,
                          item.problemId,
                          "up"
                        )}
                      >
                        <Button
                          type="submit"
                          variant="ghost"
                          size="icon"
                          className="size-7"
                          disabled={idx === 0}
                          aria-label="Move up"
                        >
                          <ArrowUp className="size-3.5" aria-hidden="true" />
                        </Button>
                      </form>
                      <form
                        action={reorderItemAction.bind(
                          null,
                          list.id,
                          list.slug,
                          item.problemId,
                          "down"
                        )}
                      >
                        <Button
                          type="submit"
                          variant="ghost"
                          size="icon"
                          className="size-7"
                          disabled={idx === list.items.length - 1}
                          aria-label="Move down"
                        >
                          <ArrowDown className="size-3.5" aria-hidden="true" />
                        </Button>
                      </form>
                      <form
                        action={removeItemFromListAction.bind(
                          null,
                          list.id,
                          list.slug,
                          item.problemId
                        )}
                      >
                        <Button
                          type="submit"
                          variant="ghost"
                          size="icon"
                          className="size-7 text-muted-foreground hover:text-destructive"
                          aria-label="Remove from list"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      </form>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Owner settings */}
        {list.isOwner && (
          <aside className="h-fit space-y-4 rounded-xl border border-border bg-card p-5">
            <h2 className="text-sm font-semibold">List settings</h2>
            <form
              action={updateListAction.bind(null, list.id, list.slug)}
              className="space-y-3"
            >
              <div className="space-y-1.5">
                <Label htmlFor="edit-title" className="text-xs">
                  Title
                </Label>
                <Input
                  id="edit-title"
                  name="title"
                  defaultValue={list.title}
                  required
                  minLength={2}
                  maxLength={80}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-desc" className="text-xs">
                  Description
                </Label>
                <Textarea
                  id="edit-desc"
                  name="description"
                  rows={3}
                  defaultValue={list.description ?? ""}
                  maxLength={500}
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  name="isPublic"
                  defaultChecked={list.isPublic}
                  className="size-4 rounded border-border accent-primary"
                />
                Public &amp; shareable link
              </label>
              <Button type="submit" size="sm" className="w-full">
                Save changes
              </Button>
            </form>

            <form
              action={deleteListAction.bind(null, list.id)}
              className="border-t border-border pt-4"
            >
              <Button
                type="submit"
                size="sm"
                variant="outline"
                className="w-full text-destructive hover:text-destructive"
              >
                Delete list
              </Button>
            </form>
          </aside>
        )}
      </div>
    </div>
  );
}
