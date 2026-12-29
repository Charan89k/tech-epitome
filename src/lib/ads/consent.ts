/**
 * Advertising consent preferences for Learn (never used on Campus).
 *
 * Strictly opt-in by default: no ad script loads and no personalized ad request
 * fires until the user explicitly chooses their preference.
 */

export const CONSENT_COOKIE_NAME = "te_ad_consent";
export const CONSENT_VERSION = 1;
export const CONSENT_MAX_AGE_SECONDS = 180 * 24 * 60 * 60; // 180 days

export type AdConsent = {
  v: 1;
  /** Whether the user allows advertising scripts and non-personalized ads. */
  ads: boolean;
  /** Whether the user allows personalized advertising cookies/data. */
  personalized: boolean;
  updatedAt: string;
};

export type ConsentModeSignal = "granted" | "denied";

export type ConsentModeState = {
  ad_storage: ConsentModeSignal;
  ad_user_data: ConsentModeSignal;
  ad_personalization: ConsentModeSignal;
  analytics_storage: ConsentModeSignal;
};

export function parseAdConsent(raw: string | undefined | null): AdConsent | null {
  if (!raw) return null;
  try {
    const decoded = raw.startsWith("{") ? raw : decodeURIComponent(raw);
    const parsed: unknown = JSON.parse(decoded);
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as Record<string, unknown>;
    if (obj.v !== CONSENT_VERSION) return null;
    if (typeof obj.ads !== "boolean" || typeof obj.personalized !== "boolean") {
      return null;
    }
    if (typeof obj.updatedAt !== "string" || Number.isNaN(Date.parse(obj.updatedAt))) {
      return null;
    }
    // Personalized ads can never be enabled when ads themselves are denied.
    return {
      v: 1,
      ads: obj.ads,
      personalized: obj.ads ? obj.personalized : false,
      updatedAt: obj.updatedAt,
    };
  } catch {
    return null;
  }
}

export function serializeAdConsent(input: {
  ads: boolean;
  personalized: boolean;
  now?: Date;
}): string {
  const value: AdConsent = {
    v: CONSENT_VERSION,
    ads: input.ads,
    personalized: input.ads ? input.personalized : false,
    updatedAt: (input.now ?? new Date()).toISOString(),
  };
  return encodeURIComponent(JSON.stringify(value));
}

export function buildConsentModeState(
  consent: AdConsent | null,
  defaultMode: ConsentModeSignal = "denied"
): ConsentModeState {
  if (!consent) {
    return {
      ad_storage: defaultMode,
      ad_user_data: defaultMode,
      ad_personalization: defaultMode,
      analytics_storage: "denied",
    };
  }
  const allowAds = consent.ads ? "granted" : "denied";
  const allowPersonalized = consent.ads && consent.personalized ? "granted" : "denied";
  return {
    ad_storage: allowAds,
    ad_user_data: allowPersonalized,
    ad_personalization: allowPersonalized,
    analytics_storage: "denied",
  };
}
