/**
 * Central badge artwork registry mapping Tech Epitome achievement slugs and
 * developer rank keys to verified static assets generated via Google Gemini
 * Nano Banana under `public/achievements/`.
 *
 * Every path listed here MUST exist on disk; slugs without a generated raster
 * yet gracefully fall back to the custom geometric `<BadgeEmblem />` SVG so
 * the UI never renders a broken image.
 */

export const BADGE_ARTWORK_PATHS: Record<string, string> = {
  // Common (polished brushed steel)
  "first-problem": "/achievements/common/first-problem.jpg",
  "ten-problems": "/achievements/common/ten-problems.jpg",
  "easy-25": "/achievements/common/easy-25.jpg",
  "first-medium": "/achievements/common/first-medium.jpg",

  // Uncommon (emerald & refined silver)
  "fifty-problems": "/achievements/uncommon/fifty-problems.jpg",

  // Rare (sapphire & silver)
  "hundred-problems": "/achievements/rare/hundred-problems.jpg",
  "medium-50": "/achievements/rare/medium-50.jpg",

  // Epic (amethyst & dark gunmetal)
  "two-fifty-problems": "/achievements/epic/two-fifty-problems.jpg",
  "hard-25": "/achievements/epic/hard-25.jpg",

  // Legendary (radiant 24k gold)
  "five-hundred-problems": "/achievements/legendary/five-hundred-problems.jpg",

  // Mythic (obsidian & iridescent crystal)
  "thousand-problems": "/achievements/mythic/thousand-problems.jpg",

  // Exclusive (bespoke floating platinum & obsidian + cyan core)
  "hidden-master": "/achievements/exclusive/hidden-master.jpg",
};

export const RANK_ARTWORK_PATHS: Record<string, string> = {};

export function getBadgeArtworkPath(slug: string): string | null {
  return BADGE_ARTWORK_PATHS[slug] ?? null;
}

export function getRankArtworkPath(shortName: string): string | null {
  return RANK_ARTWORK_PATHS[shortName.toLowerCase()] ?? null;
}
