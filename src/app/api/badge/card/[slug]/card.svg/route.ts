import { NextResponse } from "next/server";

import { renderBadgeCardSvg } from "@/lib/gamification/engine";
import { getPublicBadgeByShareSlug } from "@/services/achievements";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const badge = await getPublicBadgeByShareSlug(slug);
  if (!badge) {
    return new NextResponse("Badge not found", { status: 404 });
  }

  const svg = renderBadgeCardSvg({
    name: badge.achievement.name,
    description: badge.achievement.description,
    rarity: badge.achievement.rarity,
    displayName: badge.holderName,
    earnedDate: badge.unlockedAt.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }),
    xp: badge.achievement.xp,
  });

  return new NextResponse(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
