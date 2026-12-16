import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { signUp } from "./helpers";

/**
 * Automated accessibility checks with axe, in both themes.
 *
 * Fails on "serious" and "critical" findings only: those are the ones that
 * stop someone using a page (missing names, unreadable contrast, broken
 * landmarks). axe catches perhaps a third of real problems, so this is a
 * floor, not a certificate; keyboard and screen reader passes still matter.
 */

const PUBLIC_ROUTES = [
  "/",
  "/login",
  "/signup",
  "/explore",
  "/learn",
  "/learn/dsa",
  "/learn/dsa/dsa-foundations/complexity-analysis/why-complexity-matters",
  "/problems",
  "/problems/running-altitude",
  "/patterns",
  "/visualize",
  "/visualize/binary-search",
  "/system-design",
  "/lld",
  "/contests",
  "/aptitude",
  "/community",
  "/campus/login",
];

const SIGNED_IN_ROUTES = ["/dashboard", "/profile", "/settings", "/review"];

async function scan(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    // Monaco draws its own editor and is not ours to fix.
    .exclude(".monaco-editor")
    .analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ({
      rule: v.id,
      impact: v.impact,
      help: v.help,
      targets: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
      // Generated ids say nothing; the markup says which element it is.
      html: v.nodes.slice(0, 3).map((n) => n.html.slice(0, 160)),
    }));
}

for (const colorScheme of ["dark", "light"] as const) {
  test.describe(`accessibility, ${colorScheme} theme`, () => {
    test.use({ colorScheme });

    for (const path of PUBLIC_ROUTES) {
      test(`${path} has no serious findings`, async ({ page }) => {
        expect(await scan(page, path)).toEqual([]);
      });
    }

    test("signed-in pages have no serious findings", async ({ page }) => {
      test.setTimeout(120_000);
      await signUp(page, `a11y-${colorScheme}-${Date.now()}@techepitome.test`);
      for (const path of SIGNED_IN_ROUTES) {
        expect(await scan(page, path), path).toEqual([]);
      }
    });
  });
}
