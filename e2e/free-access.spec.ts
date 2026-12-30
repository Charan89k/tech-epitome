import { expect, test, type Page } from "@playwright/test";

import { closeDb, joinTestCollege } from "./db";
import { finishSignup } from "./helpers";

/**
 * Updated monetization and access invariants:
 *
 *   1. Core Learn content, coding practice, visualizer, and AI tutor remain
 *      accessible to every ordinary Free Learn account — never paywalled.
 *   2. `/pricing` is now a real route comparing Learn Free and Learn Pro.
 *   3. Campus remains membership-gated (never payment-gated) and PERMANENTLY
 *      advertisement-free.
 *   4. Billing endpoints enforce authentication and never grant unpaid access.
 */

const PASSWORD = "forge-e2e-password";

const LEARN_ROUTES = [
  "/dashboard",
  "/learn/dsa",
  "/learn/dsa/dsa-foundations",
  "/learn/dsa/dsa-foundations/complexity-analysis/why-complexity-matters",
  "/learn/system-design",
  "/learn/lld",
  "/patterns",
  "/patterns/sliding-window",
  "/problems",
  "/problems/running-altitude",
  "/visualize",
  "/visualize/binary-search",
  "/system-design",
  "/system-design/short-link-service",
  "/lld",
  "/lld/parking-garage",
  "/review",
  "/ai-tutor",
  "/dashboard/notes",
  "/dashboard/bookmarks",
  "/dashboard/highlights",
  "/profile",
  "/settings",
  "/settings/billing",
  "/onboarding",
] as const;

const CAMPUS_ROUTES = [
  "/interviews",
  "/prepare",
  "/prepare/generalist-loop",
  "/roadmaps",
] as const;

function uniqueEmail(tag: string): string {
  return `e2e-access-${tag}-${Date.now()}-${Math.floor(Math.random() * 10_000)}@techepitome.test`;
}

async function signUp(page: Page, tag: string): Promise<string> {
  const email = uniqueEmail(tag);
  await page.goto("/signup");
  await page.getByLabel("Name").fill("Ordinary Learner");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await finishSignup(page);
  return email;
}

test.afterAll(async () => {
  await closeDb();
});

test("an ordinary Free Learn account still reaches every learning surface without paying", async ({
  page,
}) => {
  test.slow();
  await signUp(page, "all");

  for (const route of LEARN_ROUTES) {
    const response = await page.goto(route);
    expect(response?.status(), `${route} status`).toBeLessThan(400);
    expect(page.url(), `${route} redirected to pricing`).not.toMatch(/\/pricing$/);
  }
});

test("Campus surfaces send an ordinary account to join a college, not to pay", async ({
  page,
}) => {
  await signUp(page, "campus-gate");
  for (const route of CAMPUS_ROUTES) {
    await page.goto(route);
    await expect(page, `${route} for a non-member`).toHaveURL(
      /\/campus\?need=membership$/,
      { timeout: 30_000 }
    );
    expect(page.url()).not.toMatch(/pricing|billing|checkout/);
    await expect(page.locator("[data-ad-slot]")).toHaveCount(0);
    await expect(page.locator("script[data-te-adsense='true']")).toHaveCount(0);
  }
});

test("a college member reaches Campus surfaces with zero ads", async ({ page }) => {
  test.slow();
  const email = await signUp(page, "interviews");
  await joinTestCollege(email);

  for (const route of CAMPUS_ROUTES) {
    const response = await page.goto(route);
    expect(response?.status(), `${route} status`).toBeLessThan(400);
    expect(page.url(), `${route} for a member`).not.toMatch(/\/campus/);
    await expect(page.locator("[data-ad-slot]")).toHaveCount(0);
    await expect(page.locator("script[data-te-adsense='true']")).toHaveCount(0);
  }
});

test("the AI tutor opens for an ordinary account", async ({ page }) => {
  await signUp(page, "tutor");
  await page.goto("/ai-tutor");
  await expect(
    page.getByRole("heading", { name: "AI Tutor", exact: true })
  ).toBeVisible({ timeout: 30_000 });
  await expect(page.getByLabel("Message the tutor")).toBeVisible();
  await expect(page.locator("[data-ad-slot]")).toHaveCount(0);
});

test("the pricing page renders Learn Free, Learn Pro, and ad-free Campus guarantee", async ({
  page,
}) => {
  const response = await page.goto("/pricing");
  expect(response?.status()).toBe(200);
  const body = (await page.locator("body").innerText()).toLowerCase();
  expect(body).toContain("learn free");
  expect(body).toContain("campus is permanently ad-free");
  await expect(page.locator("[data-ad-slot]")).toHaveCount(0);
  await expect(page.locator("script[data-te-adsense='true']")).toHaveCount(0);
});

test("unauthenticated billing endpoints fail closed", async ({ page }) => {
  for (const path of ["/api/billing/checkout", "/api/billing/verify", "/api/billing/cancel"]) {
    const response = await page.request.post(path, {
      data: {},
      failOnStatusCode: false,
    });
    expect(response.status(), path).toBe(401);
  }

  const webhook = await page.request.post("/api/billing/webhook/razorpay", {
    data: { event: "subscription.activated" },
    failOnStatusCode: false,
  });
  expect([401, 503]).toContain(webhook.status());
});
