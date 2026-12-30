import "server-only";

import { cookies, headers } from "next/headers";

import { getCurrentUser } from "@/lib/auth/session";
import { clientEnv, isAdSenseConfigured } from "@/lib/env";
import {
  canShowAds,
  isAdEligiblePathname,
  type AdEligibilityResult,
} from "@/lib/ads/config";
import {
  CONSENT_COOKIE_NAME,
  parseAdConsent,
  type AdConsent,
} from "@/lib/ads/consent";
import { productForPath } from "@/lib/navigation";
import { getUserEntitlements } from "@/services/entitlements";

export type ServerAdContext = {
  pathname: string;
  nonce: string | undefined;
  adsConfigured: boolean;
  clientId: string | null;
  isCampus: boolean;
  isAdmin: boolean;
  isAdFree: boolean;
  routeEligible: boolean;
  consent: AdConsent | null;
  decision: AdEligibilityResult;
  cmpEnabled: boolean;
  consentModeDefault: "denied" | "granted";
};

/**
 * Single server-side source of truth for advertising context & eligibility.
 * Used by layouts and `<ServerAdSlot>` so client components can never bypass
 * entitlements, role boundaries, route allowlists, or Campus isolation.
 */
export async function getServerAdContext(
  explicitPathname?: string
): Promise<ServerAdContext> {
  const hdrs = await headers();
  const pathname = explicitPathname ?? hdrs.get("x-pathname") ?? "/";
  const nonce = hdrs.get("x-nonce") ?? undefined;
  const user = await getCurrentUser();
  const entitlement = await getUserEntitlements(user?.id);
  const cookieStore = await cookies();
  const consent = parseAdConsent(cookieStore.get(CONSENT_COOKIE_NAME)?.value);
  const adsConfigured = isAdSenseConfigured();
  const isCampus = productForPath(pathname) === "campus";
  const isAdmin = user?.role === "ADMIN";
  const isAdFree = isAdmin || entitlement.isAdFree;
  const routeEligible = isAdEligiblePathname(pathname);

  const decision = canShowAds({
    user,
    entitlement: { isAdFree },
    pathname,
    consent,
    adsEnabled: adsConfigured,
    clientId: clientEnv.NEXT_PUBLIC_ADSENSE_CLIENT_ID,
  });

  return {
    pathname,
    nonce,
    adsConfigured,
    clientId: adsConfigured ? (clientEnv.NEXT_PUBLIC_ADSENSE_CLIENT_ID ?? null) : null,
    isCampus,
    isAdmin,
    isAdFree,
    routeEligible,
    consent,
    decision,
    cmpEnabled: clientEnv.NEXT_PUBLIC_CMP_ENABLED === "true",
    consentModeDefault: clientEnv.NEXT_PUBLIC_CONSENT_MODE_DEFAULT,
  };
}
