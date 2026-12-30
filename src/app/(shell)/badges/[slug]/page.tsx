import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ShieldCheck } from "lucide-react";

import { BadgeArtwork } from "@/components/achievements/badge-artwork";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CATEGORY_LABELS, RARITY_META } from "@/lib/gamification/engine";
import { getPublicBadgeByShareSlug } from "@/services/achievements";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/badges/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const badge = await getPublicBadgeByShareSlug(slug);
  if (!badge) return { title: "Badge not found" };

  return {
    title: `${badge.achievement.name} — Verified Badge`,
    description: `${badge.holderName} earned ${badge.achievement.name} on Tech Epitome: ${badge.achievement.description}`,
    openGraph: {
      title: `${badge.achievement.name} · Tech Epitome`,
      description: `Earned by ${badge.holderName} (${RARITY_META[badge.achievement.rarity].label})`,
      images: [`/api/badge/card/${encodeURIComponent(slug)}/card.svg`],
    },
  };
}

export default async function PublicBadgePage({
  params,
}: PageProps<"/badges/[slug]">) {
  const { slug } = await params;
  const badge = await getPublicBadgeByShareSlug(slug);
  if (!badge) notFound();

  const meta = RARITY_META[badge.achievement.rarity];
  const earnedDate = badge.unlockedAt.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center px-4 py-12 text-center sm:px-6">
      <div className={`w-full rounded-2xl border ${meta.border} ${meta.bg} p-8`}>
        <div className="flex justify-center">
          <BadgeArtwork
            slug={badge.achievement.slug}
            name={badge.achievement.name}
            rarity={badge.achievement.rarity}
            unlocked
            size={128}
          />
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <Badge variant="outline" className={meta.text}>
            {meta.label}
          </Badge>
          <Badge variant="outline">
            {CATEGORY_LABELS[badge.achievement.category]}
          </Badge>
          <Badge variant="outline" className="font-mono">
            +{badge.achievement.xp} XP
          </Badge>
        </div>

        <h1 className="mt-4 text-3xl font-bold tracking-tight">
          {badge.achievement.name}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {badge.achievement.description}
        </p>

        <div className="mt-6 border-t border-border/60 pt-5 text-sm">
          <p>
            Earned by <strong>{badge.holderName}</strong>
          </p>
          <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5 text-success" aria-hidden="true" />
            Verified server-side · {earnedDate}
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {badge.username && (
          <Button asChild variant="outline" size="sm">
            <Link href={`/u/${badge.username}`}>View public profile</Link>
          </Button>
        )}
        <Button asChild size="sm">
          <Link href="/achievements">Explore achievements</Link>
        </Button>
      </div>
    </div>
  );
}
