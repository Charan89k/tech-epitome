import { existsSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { BADGE_ARTWORK_PATHS, RANK_ARTWORK_PATHS } from "./badge-assets";

describe("badge artwork registry", () => {
  const pub = join(process.cwd(), "public");

  it("points every registered achievement badge to a real file on disk", () => {
    const entries = Object.entries(BADGE_ARTWORK_PATHS);
    expect(entries.length).toBeGreaterThanOrEqual(10);
    for (const [slug, rel] of entries) {
      expect(rel.startsWith("/achievements/"), slug).toBe(true);
      const diskPath = join(pub, rel.replace(/^\//, ""));
      expect(existsSync(diskPath), `${slug} -> ${diskPath}`).toBe(true);
    }
  });

  it("points every registered rank badge to a real file on disk", () => {
    for (const [rank, rel] of Object.entries(RANK_ARTWORK_PATHS)) {
      const diskPath = join(pub, rel.replace(/^\//, ""));
      expect(existsSync(diskPath), `${rank} -> ${diskPath}`).toBe(true);
    }
  });
});
