import { describe, expect, it } from "vitest";

import {
  FREE_ENTITLEMENTS,
  evaluateSubscriptionEntitlement,
  resolveUserEntitlements,
  type EntitlementSubscriptionInput,
} from "./entitlements";

const NOW = new Date("2026-12-29T00:00:00.000Z");
const FUTURE = new Date("2027-01-29T00:00:00.000Z");
const PAST = new Date("2026-12-01T00:00:00.000Z");
const GRACE = new Date("2027-01-01T00:00:00.000Z");

function sub(overrides: Partial<EntitlementSubscriptionInput>): EntitlementSubscriptionInput {
  return {
    id: "sub_1",
    status: "ACTIVE",
    planKey: "learn_pro_monthly",
    planName: "Learn Pro (Monthly)",
    isPaid: true,
    adFree: true,
    currentPeriodStart: PAST,
    currentPeriodEnd: FUTURE,
    nextBillingAt: FUTURE,
    gracePeriodEndsAt: null,
    cancelledAt: null,
    endedAt: null,
    cancelAtPeriodEnd: false,
    refundedAt: null,
    ...overrides,
  };
}

describe("entitlements", () => {
  it("returns Free when user has no subscriptions", () => {
    expect(resolveUserEntitlements([], NOW)).toEqual(FREE_ENTITLEMENTS);
  });

  it("grants ad-free Paid access for ACTIVE subscriptions", () => {
    const result = resolveUserEntitlements([sub({ status: "ACTIVE" })], NOW);
    expect(result.tier).toBe("PAID");
    expect(result.isPaid).toBe(true);
    expect(result.isAdFree).toBe(true);
    expect(result.inGracePeriod).toBe(false);
  });

  it("keeps ad-free access during CANCELLED with cancelAtPeriodEnd and future period", () => {
    const result = resolveUserEntitlements(
      [
        sub({
          status: "CANCELLED",
          cancelAtPeriodEnd: true,
          cancelledAt: PAST,
          currentPeriodEnd: FUTURE,
          endedAt: FUTURE,
        }),
      ],
      NOW
    );
    expect(result.isPaid).toBe(true);
    expect(result.isAdFree).toBe(true);
    expect(result.cancelAtPeriodEnd).toBe(true);
  });

  it("reverts immediately when cancelled immediately or period ended", () => {
    const immediate = resolveUserEntitlements(
      [
        sub({
          status: "CANCELLED",
          cancelAtPeriodEnd: false,
          cancelledAt: PAST,
          endedAt: PAST,
        }),
      ],
      NOW
    );
    expect(immediate.isPaid).toBe(false);
    expect(immediate.isAdFree).toBe(false);

    const periodElapsed = resolveUserEntitlements(
      [
        sub({
          status: "CANCELLED",
          cancelAtPeriodEnd: true,
          currentPeriodEnd: PAST,
          endedAt: PAST,
        }),
      ],
      NOW
    );
    expect(periodElapsed.isPaid).toBe(false);
    expect(periodElapsed.isAdFree).toBe(false);
  });

  it("honors configurable grace period on PENDING, PAST_DUE, and PAYMENT_FAILED", () => {
    for (const status of ["PENDING", "PAST_DUE", "PAYMENT_FAILED"] as const) {
      const inGrace = resolveUserEntitlements(
        [sub({ status, currentPeriodEnd: PAST, gracePeriodEndsAt: GRACE })],
        NOW
      );
      expect(inGrace.isPaid, status).toBe(true);
      expect(inGrace.isAdFree, status).toBe(true);
      expect(inGrace.inGracePeriod, status).toBe(true);

      const expiredGrace = resolveUserEntitlements(
        [sub({ status, currentPeriodEnd: PAST, gracePeriodEndsAt: PAST })],
        NOW
      );
      expect(expiredGrace.isPaid, status).toBe(false);
      expect(expiredGrace.isAdFree, status).toBe(false);
    }
  });

  it("denies entitlements for CREATED, AUTHENTICATION_REQUIRED, PAUSED, EXPIRED, REFUNDED", () => {
    for (const status of [
      "CREATED",
      "AUTHENTICATION_REQUIRED",
      "PAUSED",
      "EXPIRED",
      "REFUNDED",
    ] as const) {
      expect(evaluateSubscriptionEntitlement(sub({ status }), NOW).grantsPaid, status).toBe(
        false
      );
    }
  });

  it("never grants Paid access when plan isPaid is false", () => {
    expect(
      evaluateSubscriptionEntitlement(sub({ isPaid: false, adFree: false }), NOW).grantsPaid
    ).toBe(false);
  });
});
