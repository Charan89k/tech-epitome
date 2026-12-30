import { describe, expect, it } from "vitest";

import {
  buildConsentModeState,
  parseAdConsent,
  serializeAdConsent,
} from "./consent";

describe("ad consent", () => {
  it("round-trips valid consent preferences", () => {
    const raw = serializeAdConsent({
      ads: true,
      personalized: true,
      now: new Date("2026-12-29T00:00:00.000Z"),
    });
    expect(parseAdConsent(raw)).toEqual({
      v: 1,
      ads: true,
      personalized: true,
      updatedAt: "2026-12-29T00:00:00.000Z",
    });
  });

  it("forces personalized=false when ads=false", () => {
    const raw = encodeURIComponent(
      JSON.stringify({
        v: 1,
        ads: false,
        personalized: true,
        updatedAt: "2026-12-29T00:00:00.000Z",
      })
    );
    expect(parseAdConsent(raw)?.personalized).toBe(false);
  });

  it("rejects malformed or wrong-version cookies", () => {
    expect(parseAdConsent("not-json")).toBeNull();
    expect(parseAdConsent(JSON.stringify({ v: 2, ads: true, personalized: true }))).toBeNull();
    expect(parseAdConsent(undefined)).toBeNull();
  });

  it("defaults Consent Mode v2 to denied until granted", () => {
    expect(buildConsentModeState(null)).toEqual({
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
      analytics_storage: "denied",
    });

    expect(
      buildConsentModeState({
        v: 1,
        ads: true,
        personalized: false,
        updatedAt: "2026-12-29T00:00:00.000Z",
      })
    ).toEqual({
      ad_storage: "granted",
      ad_user_data: "denied",
      ad_personalization: "denied",
      analytics_storage: "denied",
    });
  });
});
