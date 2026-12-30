import { NextResponse } from "next/server";

import { prisma } from "@/lib/db";
import { renderGitHubStatsSvg } from "@/lib/gamification/engine";
import { getGamificationOverview } from "@/services/gamification";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ username: string }> }
) {
  const { username } = await context.params;
  const clean = username.trim().toLowerCase();

  const profile = await prisma.profile.findFirst({
    where: { username: clean, publicProfile: true },
    select: { userId: true, username: true },
  });
  if (!profile || !profile.username) {
    return new NextResponse("Profile not found or private", { status: 404 });
  }

  const overview = await getGamificationOverview(profile.userId);
  const publicBadgeCount = overview.achievements.filter(
    (a) => a.unlockedAt !== null && !a.isCampusOnly
  ).length;

  const svg = renderGitHubStatsSvg({
    username: profile.username,
    level: overview.level.level,
    title: overview.level.title,
    rankName: overview.rank.current.name,
    rankAccent: overview.rank.current.accent,
    totalXp: overview.totalXp,
    solved: overview.counters.problemsSolved,
    streak: overview.counters.currentStreak,
    badges: publicBadgeCount,
  });

  return new NextResponse(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
