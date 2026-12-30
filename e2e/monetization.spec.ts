import { expect, test, type Page } from "@playwright/test";

import { closeDb, joinTestCollege } from "./db";
import { finishSignup } from "./helpers";

const PASSWORD = "forge-e2e-password";

async function signUp(page: Page, tag: string) {
  const email = `e2e-monetize-${tag}-${Date.now()}-${Math.floor(Math.random() * 10_000)}@techepitome.test`;
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Monetization Test User");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await finishSignup(page);
  return email;
}

async function expectNoAds(page: Page, label: string) {
  await expect(page.locator("[data-ad-slot]"), label).toHaveCount(0);
  await expect(page.locator("script[data-te-adsense='true']"), label).toHaveCount(0);
  await expect(page.locator("ins.adsbygoogle"), label).toHaveCount(0);
}

test.afterAll(async () => {
  await closeDb();
});

test("pricing page toggles Monthly/Annual and never renders ads", async ({ page }) => {
  await page.goto("/pricing");
  await expect(page.getByRole("heading", { name: /Learn free, or go ad-free/i })).toBeVisible();
  await expect(page.getByText(/Tech Epitome Campus is permanently ad-free/i)).toBeVisible();

  const annual = page.getByRole("button", { name: "Annual" });
  if (await annual.isVisible()) {
    await annual.click();
    await expect(annual).toHaveAttribute("aria-pressed", "true");
  }
  await expectNoAds(page, "/pricing");
});

test("billing settings page renders Free state and empty payment history safely", async ({
  page,
}) => {
  await signUp(page, "billing-ui");
  await page.goto("/settings/billing");
  await expect(page.getByRole("heading", { name: "Plan & billing" })).toBeVisible();
  await expect(page.getByText("No payments yet")).toBeVisible();
  await expectNoAds(page, "/settings/billing");
});

test("Learn to Campus navigation and direct Campus reload contain zero ads", async ({
  page,
}) => {
  const email = await signUp(page, "nav-guard");
  await joinTestCollege(email);

  // Visit eligible Learn discovery page
  await page.goto("/explore");
  await expect(page.getByRole("heading", { name: /Practise\. Compete\./i })).toBeVisible();

  // Navigate to Campus
  await page.goto("/campus");
  await expectNoAds(page, "Learn -> Campus");

  // Hard refresh on Campus
  await page.reload();
  await expectNoAds(page, "Campus refresh");

  // Focused coding workspace and visualizer stay ad-free
  await page.goto("/problems/running-altitude");
  await expectNoAds(page, "Coding workspace");
  await page.goto("/visualize");
  await expectNoAds(page, "Visualizer");
});
