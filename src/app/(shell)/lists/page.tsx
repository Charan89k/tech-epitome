import type { Metadata } from "next";
import Link from "next/link";
import { Bookmark, Globe, Lock, Plus } from "lucide-react";

import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getCurrentUser } from "@/lib/auth/session";
import {
  listPublicProblemLists,
  listUserProblemLists,
  type ProblemListSummary,
} from "@/services/problem-lists";
import { route } from "@/lib/utils";

import { createListAction } from "./actions";

export const metadata: Metadata = {
  title: "Question Lists",
  description:
    "Organise coding problems into personal revision lists or share public collections with other learners.",
};
export const dynamic = "force-dynamic";

function ListCard({ list }: { list: ProblemListSummary }) {
  return (
    <Link
      href={route(`/lists/${list.slug}`)}
      className="group flex flex-col justify-between rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/40"
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold group-hover:text-primary">{list.title}</h3>
          <Badge variant="outline" className="shrink-0 gap-1 text-[0.65rem]">
            {list.isPublic ? (
              <>
                <Globe className="size-3" aria-hidden="true" /> Public
              </>
            ) : (
              <>
                <Lock className="size-3" aria-hidden="true" /> Private
              </>
            )}
          </Badge>
        </div>
        {list.description && (
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
            {list.description}
          </p>
        )}
      </div>

      <div className="mt-5 space-y-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {list.solvedCount} / {list.itemCount} solved
          </span>
          <span className="font-mono tabular-nums">{list.percent}%</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${list.percent}%` }}
          />
        </div>
        {list.ownerName && (
          <p className="text-[0.7rem] text-muted-foreground">by {list.ownerName}</p>
        )}
      </div>
    </Link>
  );
}

export default async function ProblemListsPage() {
  const user = await getCurrentUser();
  const [myLists, publicLists] = await Promise.all([
    user ? listUserProblemLists(user.id) : Promise.resolve([]),
    listPublicProblemLists(user?.id, 24),
  ]);
  const communityLists = publicLists.filter((l) => l.ownerId !== user?.id);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <PageHeader
        title="Question lists"
        description="Build custom revision lists, reorder problems, track completion, and optionally share lists via a public link."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/problems">Browse problems</Link>
          </Button>
        }
      />

      {user ? (
        <section className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
          <div>
            <h2 className="text-base font-semibold">Your lists</h2>
            {myLists.length === 0 ? (
              <div className="mt-3">
                <EmptyState
                  icon={Bookmark}
                  title="No lists yet"
                  description="Create your first revision list on the right, or click Save to list on any coding problem."
                />
              </div>
            ) : (
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                {myLists.map((list) => (
                  <ListCard key={list.id} list={list} />
                ))}
              </div>
            )}
          </div>

          <aside className="h-fit rounded-xl border border-border bg-card p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Plus className="size-4 text-primary" aria-hidden="true" />
              Create a list
            </h2>
            <form action={createListAction} className="mt-4 space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="list-title" className="text-xs">
                  Title
                </Label>
                <Input
                  id="list-title"
                  name="title"
                  required
                  minLength={2}
                  maxLength={80}
                  placeholder="My DSA Revision"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="list-desc" className="text-xs">
                  Description (optional)
                </Label>
                <Textarea
                  id="list-desc"
                  name="description"
                  rows={3}
                  maxLength={500}
                  placeholder="Problems to revisit before interviews"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  name="isPublic"
                  className="size-4 rounded border-border accent-primary"
                />
                Make this list public &amp; shareable
              </label>
              <Button type="submit" size="sm" className="w-full">
                Create list
              </Button>
            </form>
          </aside>
        </section>
      ) : (
        <div className="mt-6 rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
          <Link href="/login?next=%2Flists" className="font-medium text-foreground underline underline-offset-4">
            Sign in
          </Link>{" "}
          to create personal problem lists, reorder questions, and track progress.
        </div>
      )}

      <section className="mt-12 border-t border-border pt-8">
        <h2 className="text-base font-semibold">Public lists</h2>
        {communityLists.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            No public lists have been shared yet.
          </p>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {communityLists.map((list) => (
              <ListCard key={list.id} list={list} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
