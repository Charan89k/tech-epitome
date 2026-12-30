import { RARITY_META, type Rarity } from "@/lib/gamification/engine";
import { cn } from "@/lib/utils";

/**
 * Custom geometric SVG badge emblem — never emoji circles.
 * Shape evolves with rarity (circle/shield → hexagon → diamond → crown/star),
 * remaining legible from 28px (inline chips) up to 96px (share cards).
 */
export function BadgeEmblem({
  rarity,
  unlocked,
  size = 44,
  className,
}: {
  rarity: Rarity;
  unlocked: boolean;
  size?: number;
  className?: string;
}) {
  const meta = RARITY_META[rarity];
  const stroke = unlocked ? meta.stroke : "#475569";
  const fillOpacity = unlocked ? 0.18 : 0.08;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={cn("shrink-0", !unlocked && "opacity-55", className)}
    >
      {/* Outer emblem frame per rarity tier */}
      {meta.rank <= 2 && (
        <path
          d="M32 6L52 14v18c0 12.5-8.4 21.8-20 26-11.6-4.2-20-13.5-20-26V14L32 6Z"
          fill={stroke}
          fillOpacity={fillOpacity}
          stroke={stroke}
          strokeWidth="2"
        />
      )}
      {meta.rank === 3 && (
        <polygon
          points="32,5 55,18 55,46 32,59 9,46 9,18"
          fill={stroke}
          fillOpacity={fillOpacity}
          stroke={stroke}
          strokeWidth="2"
        />
      )}
      {meta.rank === 4 && (
        <>
          <polygon
            points="32,4 57,19 57,45 32,60 7,45 7,19"
            fill={stroke}
            fillOpacity={fillOpacity}
            stroke={stroke}
            strokeWidth="2"
          />
          <polygon
            points="32,12 49,22 49,42 32,52 15,42 15,22"
            stroke={stroke}
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />
        </>
      )}
      {meta.rank === 5 && (
        <polygon
          points="32,4 40,20 58,22 45,35 48,53 32,44 16,53 19,35 6,22 24,20"
          fill={stroke}
          fillOpacity={fillOpacity}
          stroke={stroke}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}
      {meta.rank >= 6 && (
        <>
          <polygon
            points="32,3 50,14 60,32 50,50 32,61 14,50 4,32 14,14"
            fill={stroke}
            fillOpacity={fillOpacity}
            stroke={stroke}
            strokeWidth="2"
          />
          <polygon
            points="32,13 43,21 48,32 43,43 32,51 21,43 16,32 21,21"
            stroke={stroke}
            strokeOpacity="0.5"
            strokeWidth="1.2"
          />
        </>
      )}

      {/* Center core glyph */}
      <circle
        cx="32"
        cy="32"
        r={unlocked ? 8 : 5}
        fill={stroke}
        fillOpacity={unlocked ? 0.9 : 0.35}
      />
      {unlocked && meta.rank >= 4 && (
        <circle
          cx="32"
          cy="32"
          r="13"
          stroke={stroke}
          strokeOpacity="0.4"
          strokeWidth="1.2"
        />
      )}
    </svg>
  );
}
