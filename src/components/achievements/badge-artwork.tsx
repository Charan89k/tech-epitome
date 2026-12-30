import { getBadgeArtworkPath } from "@/lib/gamification/badge-assets";
import type { Rarity } from "@/lib/gamification/engine";
import { cn } from "@/lib/utils";
import { BadgeEmblem } from "./badge-emblem";

/**
 * Renders the Nano Banana 3D metallic artwork when available for an
 * achievement slug, falling back cleanly to the geometric `<BadgeEmblem />`
 * SVG if an asset has not yet been generated (zero broken images).
 */
export function BadgeArtwork({
  slug,
  name,
  rarity,
  unlocked,
  size = 56,
  isSecret = false,
  className,
}: {
  slug: string;
  name: string;
  rarity: Rarity;
  unlocked: boolean;
  size?: number;
  isSecret?: boolean;
  className?: string;
}) {
  const src = isSecret && !unlocked ? null : getBadgeArtworkPath(slug);

  if (!src) {
    return (
      <BadgeEmblem
        rarity={rarity}
        unlocked={unlocked}
        size={size}
        className={className}
      />
    );
  }

  return (
    <div
      style={{ width: size, height: size }}
      className={cn(
        "relative shrink-0 overflow-hidden rounded-lg border border-border/70 bg-[#0b1120]",
        !unlocked && "opacity-45 grayscale",
        className
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={unlocked ? `${name} badge` : `${name} (locked)`}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        className="size-full object-cover"
      />
    </div>
  );
}
