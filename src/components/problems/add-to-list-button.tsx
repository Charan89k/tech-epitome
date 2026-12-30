"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, ListPlus, Plus } from "lucide-react";
import { toast } from "sonner";

import {
  quickCreateAndAddAction,
  toggleProblemInListAction,
} from "@/app/(shell)/lists/actions";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";

type ListOption = { id: string; title: string; contains: boolean };

export function AddToListButton({
  problemId,
  initialLists,
  signedIn,
  problemPath,
}: {
  problemId: string;
  initialLists: ListOption[];
  signedIn: boolean;
  problemPath: string;
}) {
  const [lists, setLists] = useState<ListOption[]>(initialLists);
  const [newTitle, setNewTitle] = useState("");
  const [pending, startTransition] = useTransition();

  if (!signedIn) {
    return (
      <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
        <Link href={`/login?next=${encodeURIComponent(problemPath)}`}>
          <ListPlus className="size-3.5" aria-hidden="true" />
          Add to list
        </Link>
      </Button>
    );
  }

  function toggle(item: ListOption) {
    const next = !item.contains;
    setLists((prev) =>
      prev.map((l) => (l.id === item.id ? { ...l, contains: next } : l))
    );
    startTransition(async () => {
      try {
        await toggleProblemInListAction({
          listId: item.id,
          problemId,
          add: next,
          path: problemPath,
        });
        toast.success(next ? `Added to "${item.title}"` : `Removed from "${item.title}"`);
      } catch {
        setLists((prev) =>
          prev.map((l) => (l.id === item.id ? { ...l, contains: !next } : l))
        );
        toast.error("Could not update list.");
      }
    });
  }

  function createQuick() {
    const trimmed = newTitle.trim();
    if (trimmed.length < 2) return;
    startTransition(async () => {
      try {
        const created = await quickCreateAndAddAction({
          title: trimmed,
          problemId,
          path: problemPath,
        });
        setLists((prev) => [
          { id: created.id, title: created.title, contains: true },
          ...prev,
        ]);
        setNewTitle("");
        toast.success(`Created "${created.title}" and added problem`);
      } catch {
        toast.error("Could not create list.");
      }
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
          <ListPlus className="size-3.5" aria-hidden="true" />
          Save to list
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 p-1.5">
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Your lists
        </DropdownMenuLabel>
        {lists.length === 0 ? (
          <p className="px-2 py-1.5 text-xs text-muted-foreground">
            No lists yet — create one below.
          </p>
        ) : (
          lists.map((list) => (
            <DropdownMenuItem
              key={list.id}
              disabled={pending}
              onSelect={(e) => {
                e.preventDefault();
                toggle(list);
              }}
              className="flex items-center justify-between gap-2 text-sm"
            >
              <span className="truncate">{list.title}</span>
              {list.contains && (
                <Check className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
              )}
            </DropdownMenuItem>
          ))
        )}

        <DropdownMenuSeparator />

        <div className="flex items-center gap-1.5 p-1">
          <Input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="New list title"
            className="h-8 text-xs"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                createQuick();
              }
            }}
          />
          <Button
            type="button"
            size="icon"
            variant="secondary"
            className="size-8 shrink-0"
            disabled={pending || newTitle.trim().length < 2}
            aria-label="Create list and add problem"
            onClick={createQuick}
          >
            <Plus className="size-3.5" aria-hidden="true" />
          </Button>
        </div>

        <DropdownMenuItem asChild className="mt-1 justify-center text-xs text-muted-foreground">
          <Link href="/lists">Manage all lists</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
