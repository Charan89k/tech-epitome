"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Check, Copy, Lock, Pin, Search, Share2 } from "lucide-react";
import { toast } from "sonner";

import {
  createBadgeShareLinkAction,
  toggleFeaturedBadgeAction,
} from "@/app/(shell)/achievements/actions";
import { BadgeArtwork } from "@/components/achievements/badge-artwork";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  RARITIES,
  RARITY_META,
  type AchievementCategory,
  type Rarity,
} from "@/lib/gamification/engine";
import type { AchievementProgress } from "@/services/achievements";
import { cn } from "@/lib/utils";

export function AchievementsBrowser({
  initialAchievements,
  baseUrl,
}: {
  initialAchievements: AchievementProgress[];
  baseUrl: string;
}) {
  const [items, setItems] = useState(initialAchievements);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"ALL" | AchievementCategory>("ALL");
  const [rarity, setRarity] = useState<"ALL" | Rarity>("ALL");
  const [status, setStatus] = useState<"ALL" | "EARNED" | "LOCKED">("ALL");
  const [sort, setSort] = useState<"DEFAULT" | "RARITY" | "PROGRESS">("DEFAULT");
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((a) => {
      if (category !== "ALL" && a.category !== category) return false;
      if (rarity !== "ALL" && a.rarity !== rarity) return false;
      if (status === "EARNED" && !a.unlockedAt) return false;
      if (status === "LOCKED" && a.unlockedAt) return false;
      if (q && !a.name.toLowerCase().includes(q) && !a.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    if (sort === "RARITY") {
      return [...list].sort(
        (a, b) => RARITY_META[b.rarity].rank - RARITY_META[a.rarity].rank
      );
    }
    if (sort === "PROGRESS") {
      return [...list].sort(
        (a, b) => b.current / Math.max(1, b.threshold) - a.current / Math.max(1, a.threshold)
      );
    }
    return list;
  }, [items, query, category, rarity, status, sort]);

  function onPin(slug: string) {
    startTransition(async () => {
      const res = await toggleFeaturedBadgeAction(slug);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setItems((prev) =>
        prev.map((a) => (a.slug === slug ? { ...a, featured: res.featured } : a))
      );
      toast.success(res.featured ? "Pinned to your profile" : "Unpinned from profile");
    });
  }

  function onShare(item: AchievementProgress) {
    startTransition(async () => {
      const slug = item.shareSlug ?? (await createBadgeShareLinkAction(item.slug));
      if (!slug) {
        toast.error("Campus-only badges cannot be shared publicly.");
        return;
      }
      const url = `${baseUrl.replace(/\/$/, "")}/badges/${slug}`;
      try {
        await navigator.clipboard.writeText(url);
        setCopiedSlug(item.slug);
        setTimeout(() => setCopiedSlug(null), 2000);
        toast.success("Verification link copied");
      } catch {
        toast.info(url);
      }
      setItems((prev) =>
        prev.map((a) => (a.slug === item.slug ? { ...a, shareSlug: slug } : a))
      );
    });
  }

  return (
    <div className="space-y-5">
      {/* Filter bar */}
      <div className="grid gap-2 rounded-xl border border-border bg-card p-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search
            className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search badges..."
            className="pl-8"
          />
        </div>
        <NativeSelect
          aria-label="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value as "ALL" | AchievementCategory)}
        >
          <option value="ALL">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Rarity"
          value={rarity}
          onChange={(e) => setRarity(e.target.value as "ALL" | Rarity)}
        >
          <option value="ALL">All rarities</option>
          {RARITIES.map((r) => (
            <option key={r} value={r}>
              {RARITY_META[r].label}
            </option>
          ))}
        </NativeSelect>
        <div className="flex gap-2">
          <NativeSelect
            aria-label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as "ALL" | "EARNED" | "LOCKED")}
          >
            <option value="ALL">All</option>
            <option value="EARNED">Earned</option>
            <option value="LOCKED">Locked</option>
          </NativeSelect>
          <NativeSelect
            aria-label="Sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as "DEFAULT" | "RARITY" | "PROGRESS")}
          >
            <option value="DEFAULT">Order</option>
            <option value="RARITY">Rarity</option>
            <option value="PROGRESS">Progress</option>
          </NativeSelect>
        </div>
      </div>

      {/* Badge grid */}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((a) => {
          const unlocked = a.unlockedAt !== null;
          const meta = RARITY_META[a.rarity];
          const percent = Math.round((a.current / Math.max(1, a.threshold)) * 100);

          return (
            <li
              key={a.slug}
              className={cn(
                "flex flex-col justify-between rounded-xl border p-4 transition-colors",
                unlocked ? `${meta.border} ${meta.bg}` : "border-border bg-card/60"
              )}
            >
              <div>
                <div className="flex items-start gap-3">
                  <BadgeArtwork
                    slug={a.slug}
                    name={a.name}
                    rarity={a.rarity}
                    unlocked={unlocked}
                    isSecret={a.isSecret}
                    size={52}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          "font-mono text-[0.65rem] font-semibold uppercase tracking-wide",
                          unlocked ? meta.text : "text-muted-foreground"
                        )}
                      >
                        {meta.label}
                      </span>
                      <Badge variant="outline" className="h-4 px-1.5 text-[0.6rem]">
                        {CATEGORY_LABELS[a.category]}
                      </Badge>
                      {a.isCampusOnly && (
                        <Badge variant="outline" className="h-4 gap-0.5 px-1.5 text-[0.6rem]">
                          <Lock className="size-2.5" aria-hidden="true" />
                          Campus
                        </Badge>
                      )}
                    </div>
                    <h3 className="mt-1 truncate text-sm font-semibold text-foreground">
                      {a.name}
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      {a.description}
                    </p>
                  </div>
                </div>

                {!unlocked && !a.isSecret && (
                  <div className="mt-4 space-y-1">
                    <div className="flex items-center justify-between font-mono text-[0.68rem] text-muted-foreground tabular-nums">
                      <span>
                        {a.current} / {a.threshold}
                      </span>
                      <span>{percent}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  +{a.xp} XP
                  {a.titleReward ? ` · "${a.titleReward}"` : ""}
                </span>

                {unlocked ? (
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant={a.featured ? "secondary" : "ghost"}
                      className="h-7 gap-1 px-2 text-xs"
                      disabled={pending}
                      onClick={() => onPin(a.slug)}
                    >
                      <Pin className="size-3" aria-hidden="true" />
                      {a.featured ? "Pinned" : "Pin"}
                    </Button>
                    {!a.isCampusOnly && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 gap-1 px-2 text-xs"
                        disabled={pending}
                        onClick={() => onShare(a)}
                      >
                        {copiedSlug === a.slug ? (
                          <Check className="size-3 text-success" aria-hidden="true" />
                        ) : (
                          <Share2 className="size-3" aria-hidden="true" />
                        )}
                        Share
                      </Button>
                    )}
                    {a.shareSlug && !a.isCampusOnly && (
                      <Link
                        href={`/badges/${a.shareSlug}`}
                        className="inline-flex h-7 items-center px-1.5 text-xs text-muted-foreground hover:text-foreground"
                        title="Open verification page"
                      >
                        <Copy className="size-3" aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                ) : (
                  <span className="text-[0.68rem] text-muted-foreground">
                    {a.isSecret ? "Hidden" : "Locked"}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {filtered.length === 0 && (
        <p className="rounded-xl border border-border bg-card py-10 text-center text-sm text-muted-foreground">
          No badges match those filters.
        </p>
      )}
    </div>
  );
}
