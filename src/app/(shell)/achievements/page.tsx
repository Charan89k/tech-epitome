import type { Metadata } from "next";
import Link from "next/link";
import { Award, Flame, ShieldCheck, Trophy } from "lucide-react";

import { AchievementsBrowser } from "@/components/achievements/achievements-browser";
import { EpiBitsBadge } from "@/components/gamification/epibits-badge";
import { PageHeader } from "@/components/common/page-header";
import { StatTile } from "@/components/common/stat-tile";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { RARITIES, RARITY_META } from "@/lib/gamification/engine";
import { site } from "@/lib/site";
import { getUserEpiBitsSummary } from "@/services/epibits";
import { getGamificationOverview, getUserQuests } from "@/services/gamification";

export const metadata: Metadata = {
  title: "Achievements, XP & Rank",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function AchievementsPage() {
  const user = await requireUser("/achievements");
  const [overview, quests, profile, epibits] = await Promise.all([
    getGamificationOverview(user.id),
    getUserQuests(user.id),
    prisma.profile.findUnique({
      where: { userId: user.id },
      select: { username: true, publicProfile: true },
    }),
    getUserEpiBitsSummary(user.id),
  ]);

  const baseUrl = site.url.replace(/\/$/, "");
  const embedMarkdown =
    profile?.username && profile.publicProfile
      ? `![Tech Epitome Stats](${baseUrl}/api/badge/${profile.username}/stats.svg)`
      : null;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <PageHeader
        title="Achievements & developer identity"
        description="Earn verified badges, XP, levels, developer rank, and shareable Tech Epitome cards from real submissions, streaks, courses, and contests."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <EpiBitsBadge balance={epibits.balance} />
            <Button asChild variant="outline" size="sm">
              <Link href="/leaderboard?tab=daily">Daily Streakers</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/profile">View profile</Link>
            </Button>
          </div>
        }
      />

      {/* Top identity summary */}
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        {/* Level & XP card */}
        <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-muted-foreground">Developer level</p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight">
                Level {overview.level.level}{" "}
                <span className="text-base font-medium text-muted-foreground">
                  · {overview.level.title}
                </span>
              </h2>
            </div>
            <Badge variant="outline" className="font-mono text-xs tabular-nums">
              {overview.totalXp.toLocaleString()} XP
            </Badge>
          </div>
          <div className="mt-4 space-y-1.5">
            <div className="flex items-center justify-between font-mono text-xs text-muted-foreground tabular-nums">
              <span>{overview.level.xpIntoLevel} XP into level</span>
              <span>{overview.level.xpNeeded} XP to Lv.{overview.level.level + 1}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${overview.level.progressPercent}%` }}
              />
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Problems: {overview.xpBreakdown.problemXp} XP · Badges:{" "}
            {overview.xpBreakdown.achievementXp} XP · Quests &amp; bonuses:{" "}
            {overview.xpBreakdown.bonusXp} XP
          </p>
        </section>

        {/* Independent Developer Rank */}
        <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-muted-foreground">
                Developer rank (separate from contest rating)
              </p>
              <h2
                className="mt-1 text-2xl font-bold tracking-tight"
                style={{ color: overview.rank.current.accent }}
              >
                {overview.rank.current.name}
              </h2>
            </div>
            <Badge variant="outline" className="font-mono text-xs tabular-nums">
              {overview.rank.overallPercent}%
            </Badge>
          </div>
          {overview.rank.next ? (
            <div className="mt-3 space-y-2">
              <p className="text-xs text-muted-foreground">
                Next: <strong className="text-foreground">{overview.rank.next.name}</strong>
              </p>
              <ul className="grid gap-1.5 text-xs sm:grid-cols-2">
                {overview.rank.requirements.map((req) => (
                  <li key={req.label} className="flex items-center justify-between gap-2">
                    <span className={req.met ? "text-success" : "text-muted-foreground"}>
                      {req.label}
                    </span>
                    <span className="font-mono tabular-nums">
                      {Math.min(req.current, req.target)}/{req.target}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-3 text-xs text-muted-foreground">
              Maximum developer rank achieved.
            </p>
          )}
        </section>
      </div>

      {/* Stat strip */}
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Earned"
          value={`${overview.unlockedCount}/${overview.totalAchievements}`}
          hint={`${overview.completionPercent}% complete`}
          icon={Trophy}
        />
        <StatTile
          label="Problems solved"
          value={overview.counters.problemsSolved}
          hint={`${overview.counters.languagesUsed} language${overview.counters.languagesUsed === 1 ? "" : "s"}`}
          icon={ShieldCheck}
        />
        <StatTile
          label="Current streak"
          value={`${overview.counters.currentStreak}d`}
          hint={`best ${overview.counters.longestStreak}d`}
          icon={Flame}
        />
        <StatTile
          label="Pinned badges"
          value={`${overview.featured.length}/6`}
          hint="shown on profile"
          icon={Award}
        />
      </div>

      {/* Rarity distribution */}
      <div className="mt-5 flex flex-wrap gap-2">
        {RARITIES.map((r) => (
          <div
            key={r}
            className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5 text-xs"
          >
            <span className={RARITY_META[r].text}>{RARITY_META[r].label}</span>
            <span className="font-mono text-muted-foreground tabular-nums">
              {overview.rarityDistribution[r]}
            </span>
          </div>
        ))}
      </div>

      {/* Daily / Weekly / Monthly Quests */}
      {quests.length > 0 && (
        <section className="mt-8">
          <h2 className="text-base font-semibold">Active quests</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {quests.map((q) => (
              <div
                key={q.slug}
                className="rounded-xl border border-border bg-card p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="outline" className="text-[0.62rem]">
                    {q.cadence}
                  </Badge>
                  <span className="font-mono text-xs text-muted-foreground">
                    +{q.xpReward} XP
                  </span>
                </div>
                <h3 className="mt-2 text-sm font-semibold">{q.title}</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">{q.description}</p>
                <div className="mt-3 space-y-1">
                  <div className="flex items-center justify-between font-mono text-[0.68rem] tabular-nums">
                    <span className={q.completed ? "text-success" : "text-muted-foreground"}>
                      {q.completed ? "Completed" : `${q.current} / ${q.target}`}
                    </span>
                    <span className="text-muted-foreground">
                      {Math.round((q.current / Math.max(1, q.target)) * 100)}%
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className={q.completed ? "h-full rounded-full bg-success" : "h-full rounded-full bg-primary"}
                      style={{
                        width: `${Math.round((q.current / Math.max(1, q.target)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Badge Collection Browser */}
      <section className="mt-10">
        <h2 className="mb-3 text-base font-semibold">Badge collection</h2>
        <AchievementsBrowser
          initialAchievements={overview.achievements}
          baseUrl={baseUrl}
        />
      </section>

      {/* EpiBits Ledger */}
      <section className="mt-10 rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">EpiBits (EB) ledger</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Earned: +{epibits.totalEarned} EB · Spent: {epibits.totalSpent} EB ·
              Immutable server-verified history.
            </p>
          </div>
          <EpiBitsBadge balance={epibits.balance} />
        </div>
        {epibits.transactions.length === 0 ? (
          <p className="mt-3 text-xs text-muted-foreground">
            Solve a previously unsolved problem to earn your first +1 EB.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border text-xs">
            {epibits.transactions.slice(0, 10).map((tx) => (
              <li
                key={tx.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{tx.reason}</p>
                  <p className="text-[0.68rem] text-muted-foreground">
                    {tx.kind.replace(/_/g, " ")} ·{" "}
                    {tx.createdAt.toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })}
                  </p>
                </div>
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span className={tx.amount >= 0 ? "text-success" : "text-warning"}>
                    {tx.amount >= 0 ? `+${tx.amount}` : tx.amount} EB
                  </span>
                  <span className="text-muted-foreground">bal {tx.balanceAfter}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* GitHub README Embed */}
      <section className="mt-10 rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold">GitHub README showcase</h2>
        {embedMarkdown ? (
          <div className="mt-2 space-y-2">
            <p className="text-xs text-muted-foreground">
              Add your live Tech Epitome stats card to your GitHub profile README
              (public Learn data only — zero private or Campus info):
            </p>
            <code className="block overflow-x-auto rounded-md border border-border bg-background px-3 py-2 font-mono text-xs">
              {embedMarkdown}
            </code>
          </div>
        ) : (
          <p className="mt-1.5 text-xs text-muted-foreground">
            Set a username and enable your public profile in{" "}
            <Link href="/settings" className="text-foreground underline underline-offset-4">
              Settings
            </Link>{" "}
            to generate your GitHub README stats card URL.
          </p>
        )}
      </section>
    </div>
  );
}
