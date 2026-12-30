import { describe, expect, it } from "vitest";

import { canShowAds, isAdEligiblePathname } from "./config";
import type { AdConsent } from "./consent";

const CONSENT_ALL: AdConsent = {
  v: 1,
  ads: true,
  personalized: true,
  updatedAt: "2026-12-29T00:00:00.000Z",
};

const CONSENT_NPA: AdConsent = {
  v: 1,
  ads: true,
  personalized: false,
  updatedAt: "2026-12-29T00:00:00.000Z",
};

const CONSENT_DENIED: AdConsent = {
  v: 1,
  ads: false,
  personalized: false,
  updatedAt: "2026-12-29T00:00:00.000Z",
};

const CLIENT_ID = "ca-pub-1234567890123456";

describe("isAdEligiblePathname", () => {
  it.each([
    "/explore",
    "/features",
    "/learn",
    "/learn/dsa",
    "/learn/dsa/dsa-foundations",
    "/patterns",
    "/patterns/sliding-window",
    "/problems",
  ])("allows approved Learn path %s", (path) => {
    expect(isAdEligiblePathname(path)).toBe(true);
  });

  it.each([
    "/campus",
    "/campus/my-college",
    "/campus/my-college/exams",
    "/campus/exams",
    "/campus/login",
    "/campus/login/student",
    "/campus/login/teacher",
    "/interviews",
    "/interviews/abc",
    "/prepare",
    "/prepare/generalist-loop",
    "/roadmaps",
    "/admin",
    "/admin/billing",
    "/login",
    "/signup",
    "/forgot-password",
    "/reset-password/tok",
    "/settings",
    "/settings/billing",
    "/pricing",
    "/share/token",
    "/trace/python-worker.js",
    "/problems/two-sum",
    "/system-design/short-link",
    "/lld/parking-garage",
    "/visualize",
    "/visualize/binary-search",
    "/sql",
    "/ai-tutor",
    "/aptitude",
    "/dashboard",
    "/api/billing/checkout",
  ])("blocks disallowed path %s", (path) => {
    expect(isAdEligiblePathname(path)).toBe(false);
  });
});

describe("canShowAds", () => {
  it("allows ads only for consenting Free Learn users on approved Learn routes", () => {
    expect(
      canShowAds({
        user: { id: "u1", role: "USER" },
        entitlement: { isAdFree: false },
        pathname: "/learn/dsa",
        consent: CONSENT_ALL,
        adsEnabled: true,
        clientId: CLIENT_ID,
      })
    ).toEqual({ allowed: true, personalized: true, clientId: CLIENT_ID });

    expect(
      canShowAds({
        user: null,
        entitlement: { isAdFree: false },
        pathname: "/explore",
        consent: CONSENT_NPA,
        adsEnabled: true,
        clientId: CLIENT_ID,
      })
    ).toEqual({ allowed: true, personalized: false, clientId: CLIENT_ID });
  });

  it("blocks ads for Paid Learn users even with consent on approved routes", () => {
    expect(
      canShowAds({
        user: { id: "u1", role: "USER" },
        entitlement: { isAdFree: true },
        pathname: "/learn/dsa",
        consent: CONSENT_ALL,
        adsEnabled: true,
        clientId: CLIENT_ID,
      })
    ).toEqual({ allowed: false, reason: "paid_entitlement" });
  });

  it("ALWAYS blocks ads on Campus regardless of subscription or consent", () => {
    for (const isAdFree of [false, true]) {
      expect(
        canShowAds({
          user: { id: "u1", role: "USER" },
          entitlement: { isAdFree },
          pathname: "/campus/college-a",
          consent: CONSENT_ALL,
          adsEnabled: true,
          clientId: CLIENT_ID,
        })
      ).toEqual({ allowed: false, reason: "campus_product" });
    }
  });

  it("blocks ads for platform super administrators", () => {
    expect(
      canShowAds({
        user: { id: "admin", role: "ADMIN" },
        entitlement: { isAdFree: false },
        pathname: "/explore",
        consent: CONSENT_ALL,
        adsEnabled: true,
        clientId: CLIENT_ID,
      })
    ).toEqual({ allowed: false, reason: "admin_user" });
  });

  it("blocks ads without explicit consent or when ads are disabled", () => {
    expect(
      canShowAds({
        user: null,
        entitlement: { isAdFree: false },
        pathname: "/explore",
        consent: null,
        adsEnabled: true,
        clientId: CLIENT_ID,
      })
    ).toEqual({ allowed: false, reason: "consent_required" });

    expect(
      canShowAds({
        user: null,
        entitlement: { isAdFree: false },
        pathname: "/explore",
        consent: CONSENT_DENIED,
        adsEnabled: true,
        clientId: CLIENT_ID,
      })
    ).toEqual({ allowed: false, reason: "consent_required" });

    expect(
      canShowAds({
        user: null,
        entitlement: { isAdFree: false },
        pathname: "/explore",
        consent: CONSENT_ALL,
        adsEnabled: false,
        clientId: CLIENT_ID,
      })
    ).toEqual({ allowed: false, reason: "ads_disabled" });
  });
});
