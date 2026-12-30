import type { Metadata } from "next";
import Link from "next/link";
import { Flame, Medal, Trophy } from "lucide-react";

import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { getCurrentUser } from "@/lib/auth/session";
import { computeLevelFromXp } from "@/lib/gamification/engine";
import { prisma } from "@/lib/db";
import { cn, route } from "@/lib/utils";
import {
  getDailyStreakersLeaderboard,
  getLeaderboard,
  type StreakerScope,
} from "@/services/leaderboard";

export const metadata: Metadata = {
  title: "Leaderboard & Daily Streakers",
  description:
    "Learners who opted into public profiles, ranked by active streak or problems solved.",
  alternates: { canonical: "/leaderboard" },
};
export const dynamic = "force-dynamic";

const TABS = [
  { key: "daily", label: "Daily Streakers" },
  { key: "weekly", label: "Weekly" },
  { key: "monthly", label: "Monthly" },
  { key: "all-time", label: "All-Time Streaks" },
  { key: "solved", label: "Problems Solved" },
] as const;

export default async function LeaderboardPage({
  searchParams,
}: PageProps<"/leaderboard">) {
  const sp = await searchParams;
  const tabRaw = typeof sp.tab === "string" ? sp.tab : "daily";
  const tab = TABS.some((t) => t.key === tabRaw) ? tabRaw : "daily";
  const user = await getCurrentUser();
  const viewerProfile = user
    ? await prisma.profile.findUnique({
        where: { userId: user.id },
        select: { username: true },
      })
    : null;
  const viewerUsername = viewerProfile?.username ?? null;

  const isSolvedTab = tab === "solved";
  const streakers = isSolvedTab
    ? []
    : await getDailyStreakersLeaderboard(tab as StreakerScope, 50);
  const solvedRows = isSolvedTab ? await getLeaderboard(100) : [];
  const top3 = streakers.slice(0, 3);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <PageHeader
        eyebrow="Compete"
        title={isSolvedTab ? "Leaderboard" : "Daily Streakers"}
        description="Ranked from genuine verified activity only. Nobody is listed unless they enable a public profile in Settings."
      />

      {/* Tabs */}
      <nav
        aria-label="Leaderboard filters"
        className="mt-5 flex overflow-x-auto border-b border-border"
      >
        {TABS.map((item) => {
          const active = item.key === tab;
          return (
            <Link
              key={item.key}
              href={`/leaderboard?tab=${item.key}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative shrink-0 px-3.5 py-2.5 text-sm transition-colors",
                "after:absolute after:inset-x-2 after:bottom-0 after:h-0.5",
                active
                  ? "font-medium text-foreground after:bg-primary"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {isSolvedTab ? (
        solvedRows.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              icon={Medal}
              title="Nobody is listed yet"
              description="Solve a problem and turn on your public profile in Settings to be the first."
            />
          </div>
        ) : (
          <div className="mt-6 overflow-x-auto rounded-lg border border-border bg-card">
            <table className="w-full min-w-[32rem] text-sm">
              <caption className="sr-only">Learners ranked by problems solved</caption>
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left [&>th]:label-mono [&>th]:font-normal">
                  <th scope="col" className="px-4 py-2.5">#</th>
                  <th scope="col" className="px-4 py-2.5">Learner</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Solved</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Easy</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Medium</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Hard</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Streak</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-mono">
                {solvedRows.map((row, i) => (
                  <tr
                    key={row.username}
                    className={
                      viewerUsername && row.username === viewerUsername
                        ? "bg-primary/8"
                        : undefined
                    }
                  >
                    <td className="px-4 py-2.5">{i + 1}</td>
                    <td className="px-4 py-2.5 font-sans">
                      <Link
                        href={route(`/u/${row.username}`)}
                        className="text-info hover:underline"
                      >
                        {row.username}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-right">{row.problemsSolved}</td>
                    <td className="px-4 py-2.5 text-right">{row.easySolved}</td>
                    <td className="px-4 py-2.5 text-right">{row.mediumSolved}</td>
                    <td className="px-4 py-2.5 text-right">{row.hardSolved}</td>
                    <td className="px-4 py-2.5 text-right">{row.currentStreak}d</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : streakers.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={Flame}
            title="No active streakers yet"
            description="Solve at least one qualifying problem today and opt into a public profile in Settings to appear on Daily Streakers."
          />
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          {/* Top 3 podium */}
          {top3.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-3">
              {top3.map((row, idx) => (
                <Link
                  key={row.username}
                  href={route(`/u/${row.username}`)}
                  className={cn(
                    "rounded-xl border bg-card p-5 transition-colors hover:border-primary/40",
                    idx === 0
                      ? "border-amber-500/50 bg-amber-500/5"
                      : "border-border"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                      <Trophy
                        className={cn(
                          "size-3.5",
                          idx === 0 ? "text-amber-400" : "text-muted-foreground"
                        )}
                        aria-hidden="true"
                      />
                      #{idx + 1}
                    </span>
                    <Badge variant="outline" className="font-mono text-[0.65rem]">
                      Lv.{computeLevelFromXp(row.totalXp).level}
                    </Badge>
                  </div>
                  <p className="mt-3 truncate text-base font-semibold">
                    {row.username}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 font-mono text-lg font-bold text-primary">
                    <Flame className="size-4" aria-hidden="true" />
                    {tab === "all-time" ? `${row.longestStreak}d` : `${row.currentStreak}d`}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {row.problemsSolved} solved · {row.solvedToday} today
                  </p>
                </Link>
              ))}
            </div>
          )}

          {/* Full ranked table */}
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <table className="w-full min-w-[34rem] text-sm">
              <caption className="sr-only">Daily Streakers leaderboard</caption>
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left [&>th]:label-mono [&>th]:font-normal">
                  <th scope="col" className="px-4 py-2.5">#</th>
                  <th scope="col" className="px-4 py-2.5">Learner</th>
                  <th scope="col" className="px-4 py-2.5 text-right">
                    {tab === "all-time" ? "Best streak" : "Streak"}
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right">Today</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Solved</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Level</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-mono">
                {streakers.map((row, i) => (
                  <tr
                    key={row.username}
                    className={
                      viewerUsername && row.username === viewerUsername
                        ? "bg-primary/8"
                        : undefined
                    }
                  >
                    <td className="px-4 py-2.5">{i + 1}</td>
                    <td className="px-4 py-2.5 font-sans">
                      <Link
                        href={route(`/u/${row.username}`)}
                        className="text-info hover:underline"
                      >
                        {row.username}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {tab === "all-time"
                        ? `${row.longestStreak}d`
                        : `${row.currentStreak}d`}
                    </td>
                    <td className="px-4 py-2.5 text-right">{row.solvedToday}</td>
                    <td className="px-4 py-2.5 text-right">{row.problemsSolved}</td>
                    <td className="px-4 py-2.5 text-right">
                      Lv.{computeLevelFromXp(row.totalXp).level}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
