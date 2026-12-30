import { clientEnv } from "@/lib/env";
import { productForPath } from "@/lib/navigation";
import type { AdConsent } from "@/lib/ads/consent";

/**
 * Centralized Google AdSense allowlist and eligibility rules.
 *
 * Manual slots only — Auto Ads must NEVER be enabled.
 * Explicit allowlist only — any route not matched here returns false.
 *
 * Mandatory invariants:
 *   - Campus is PERMANENTLY ad-free regardless of subscription status.
 *   - Paid Learn users are ad-free everywhere in Learn.
 *   - Platform admins never see ads.
 *   - Auth, billing, checkout, settings, admin, trace workers, exams,
 *     interviews, coding editors, and focused workspaces never show ads.
 */

export type AdSlotKey = "discovery" | "content" | "listing";

export const AD_SLOTS: Record<
  AdSlotKey,
  { label: string; minHeightPx: number; format: "auto" | "horizontal" }
> = {
  discovery: {
    label: "Advertisement",
    minHeightPx: 90,
    format: "horizontal",
  },
  content: {
    label: "Advertisement",
    minHeightPx: 90,
    format: "auto",
  },
  listing: {
    label: "Advertisement",
    minHeightPx: 90,
    format: "horizontal",
  },
};

export function getAdSlotId(slot: AdSlotKey): string | undefined {
  switch (slot) {
    case "discovery":
      return clientEnv.NEXT_PUBLIC_ADSENSE_SLOT_DISCOVERY;
    case "content":
      return clientEnv.NEXT_PUBLIC_ADSENSE_SLOT_CONTENT;
    case "listing":
      return clientEnv.NEXT_PUBLIC_ADSENSE_SLOT_LISTING;
  }
}

/**
 * Explicit allowlist of Learn/public paths approved for restrained manual ad
 * slots. Coding workspaces (`/problems/<slug>`, `/system-design/<slug>`,
 * `/lld/<slug>`), labs (`/visualize`, `/sql`), quizzes (`/aptitude`), AI
 * tutor, Campus, admin, auth, settings, and billing are intentionally excluded.
 */
const ALLOWED_EXACT_PATHS = new Set([
  "/explore",
  "/features",
  "/learn",
  "/patterns",
  "/problems",
]);

const ALLOWED_PATTERNS: RegExp[] = [
  // Track landing pages: /learn/dsa, /learn/system-design, /learn/lld, /learn/courses
  /^\/learn\/[a-z0-9-]+$/,
  // Course overview pages: /learn/<track>/<course>
  /^\/learn\/[a-z0-9-]+\/[a-z0-9-]+$/,
  // Pattern reading pages: /patterns/<slug>
  /^\/patterns\/[a-z0-9-]+$/,
];

const NEVER_ALLOWED_PREFIXES = [
  "/campus",
  "/interviews",
  "/prepare",
  "/roadmaps",
  "/admin",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/account-deleted",
  "/settings",
  "/pricing",
  "/share",
  "/trace",
  "/api",
  "/onboarding",
  "/ai-tutor",
  "/review",
  "/profile",
  "/u",
  "/dashboard",
  "/sql",
  "/visualize",
  "/aptitude",
  "/community/new",
  "/community/moderation",
  "/community/blocked",
];

function normalizePath(pathname: string): string {
  if (!pathname) return "/";
  const clean = pathname.split("?")[0]?.split("#")[0] ?? "/";
  if (clean.length > 1 && clean.endsWith("/")) return clean.slice(0, -1);
  return clean;
}

export function isAdEligiblePathname(pathname: string): boolean {
  const path = normalizePath(pathname);

  // Hard product boundary: Campus is permanently ad-free.
  if (productForPath(path) === "campus") return false;

  if (
    NEVER_ALLOWED_PREFIXES.some(
      (prefix) => path === prefix || path.startsWith(`${prefix}/`)
    )
  ) {
    return false;
  }

  if (ALLOWED_EXACT_PATHS.has(path)) return true;
  return ALLOWED_PATTERNS.some((pattern) => pattern.test(path));
}

export type AdBlockReason =
  | "ads_disabled"
  | "campus_product"
  | "admin_user"
  | "paid_entitlement"
  | "route_not_allowed"
  | "consent_required";

export type AdEligibilityResult =
  | {
      allowed: true;
      personalized: boolean;
      clientId: string;
    }
  | {
      allowed: false;
      reason: AdBlockReason;
    };

export function canShowAds(params: {
  user: { id?: string; role?: "USER" | "ADMIN" } | null;
  entitlement: { isAdFree: boolean };
  pathname: string;
  consent: AdConsent | null;
  adsEnabled?: boolean;
  clientId?: string;
}): AdEligibilityResult {
  const adsEnabled = params.adsEnabled ?? clientEnv.NEXT_PUBLIC_ADS_ENABLED === "true";
  const clientId = params.clientId ?? clientEnv.NEXT_PUBLIC_ADSENSE_CLIENT_ID;

  if (!adsEnabled || !clientId) {
    return { allowed: false, reason: "ads_disabled" };
  }

  // Campus must ALWAYS be ad-free regardless of subscription or consent.
  if (productForPath(normalizePath(params.pathname)) === "campus") {
    return { allowed: false, reason: "campus_product" };
  }

  // Platform super administrators never see advertisements.
  if (params.user?.role === "ADMIN") {
    return { allowed: false, reason: "admin_user" };
  }

  // Paid Learn users with valid ad-free entitlement never see advertisements.
  if (params.entitlement.isAdFree) {
    return { allowed: false, reason: "paid_entitlement" };
  }

  // Only explicitly allowlisted Learn routes are eligible.
  if (!isAdEligiblePathname(params.pathname)) {
    return { allowed: false, reason: "route_not_allowed" };
  }

  // Do not load or serve ads without explicit consent preference.
  if (!params.consent || !params.consent.ads) {
    return { allowed: false, reason: "consent_required" };
  }

  return {
    allowed: true,
    personalized: params.consent.personalized,
    clientId,
  };
}
