import type { SubscriptionStatus } from "@/generated/prisma/enums";
import { PLAN_KEYS, subscriptionStatusPriority } from "@/lib/billing/plans";

/**
 * Pure, centralized entitlement evaluation logic.
 *
 * Single source of truth used by:
 *   - server-side billing/subscription services
 *   - advertising eligibility (`canShowAds`)
 *   - pricing and billing UI
 *   - admin overview
 *
 * Never trusts client cookies, local storage, query params, or plan strings.
 */

export type EntitlementSubscriptionInput = {
  id: string;
  status: SubscriptionStatus;
  planKey: string;
  planName: string;
  adFree: boolean;
  isPaid: boolean;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  nextBillingAt: Date | null;
  gracePeriodEndsAt: Date | null;
  cancelledAt: Date | null;
  endedAt: Date | null;
  cancelAtPeriodEnd: boolean;
  refundedAt: Date | null;
};

export type UserEntitlements = {
  tier: "FREE" | "PAID";
  planKey: string;
  planName: string;
  isPaid: boolean;
  isAdFree: boolean;
  status: SubscriptionStatus | "FREE";
  inGracePeriod: boolean;
  cancelAtPeriodEnd: boolean;
  subscriptionId: string | null;
  currentPeriodEnd: Date | null;
  nextBillingAt: Date | null;
  gracePeriodEndsAt: Date | null;
};

export const FREE_ENTITLEMENTS: UserEntitlements = {
  tier: "FREE",
  planKey: PLAN_KEYS.FREE,
  planName: "Learn Free",
  isPaid: false,
  isAdFree: false,
  status: "FREE",
  inGracePeriod: false,
  cancelAtPeriodEnd: false,
  subscriptionId: null,
  currentPeriodEnd: null,
  nextBillingAt: null,
  gracePeriodEndsAt: null,
};

/**
 * Determines whether a single subscription record grants paid/ad-free
 * entitlements right now.
 */
export function evaluateSubscriptionEntitlement(
  sub: EntitlementSubscriptionInput,
  now: Date = new Date()
): { grantsPaid: boolean; inGracePeriod: boolean } {
  if (!sub.isPaid) return { grantsPaid: false, inGracePeriod: false };

  const nowMs = now.getTime();
  const periodValid =
    sub.currentPeriodEnd === null ? false : sub.currentPeriodEnd.getTime() > nowMs;
  const graceValid =
    sub.gracePeriodEndsAt !== null && sub.gracePeriodEndsAt.getTime() > nowMs;

  switch (sub.status) {
    case "ACTIVE":
      // An active subscription with no recorded end yet (short window between
      // webhook activation and period sync) or a future end grants access.
      if (sub.currentPeriodEnd === null || periodValid) {
        return { grantsPaid: true, inGracePeriod: false };
      }
      // Period elapsed without renewal confirmation: honor grace if set.
      return { grantsPaid: graceValid, inGracePeriod: graceValid };

    case "PENDING":
    case "PAST_DUE":
    case "PAYMENT_FAILED":
      // During a failed renewal retry window, keep access only inside the
      // configured grace period or remaining already-paid period.
      if (periodValid) return { grantsPaid: true, inGracePeriod: false };
      if (graceValid) return { grantsPaid: true, inGracePeriod: true };
      return { grantsPaid: false, inGracePeriod: false };

    case "CANCELLED":
      // If cancelled at period end, keep ad-free access until period ends.
      // Immediate cancellation sets `endedAt <= now` and/or clears future access.
      if (sub.endedAt && sub.endedAt.getTime() <= nowMs) {
        return { grantsPaid: false, inGracePeriod: false };
      }
      if (sub.cancelAtPeriodEnd && periodValid) {
        return { grantsPaid: true, inGracePeriod: false };
      }
      return { grantsPaid: false, inGracePeriod: false };

    case "CREATED":
    case "AUTHENTICATION_REQUIRED":
    case "PAUSED":
    case "EXPIRED":
    case "REFUNDED":
    default:
      return { grantsPaid: false, inGracePeriod: false };
  }
}

/**
 * Resolves the authoritative entitlements for a user given their subscription
 * rows (from PostgreSQL). Selects the strongest currently-granting paid
 * subscription if more than one exists, otherwise the most relevant row for
 * status display.
 */
export function resolveUserEntitlements(
  subscriptions: readonly EntitlementSubscriptionInput[],
  now: Date = new Date()
): UserEntitlements {
  if (subscriptions.length === 0) return FREE_ENTITLEMENTS;

  const evaluated = subscriptions.map((sub) => ({
    sub,
    result: evaluateSubscriptionEntitlement(sub, now),
  }));

  const granting = evaluated
    .filter((entry) => entry.result.grantsPaid)
    .sort((a, b) => {
      const aEnd = a.sub.currentPeriodEnd?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const bEnd = b.sub.currentPeriodEnd?.getTime() ?? Number.MAX_SAFE_INTEGER;
      return bEnd - aEnd;
    });

  if (granting.length > 0) {
    const winner = granting[0]!;
    return {
      tier: "PAID",
      planKey: winner.sub.planKey,
      planName: winner.sub.planName,
      isPaid: true,
      isAdFree: winner.sub.adFree,
      status: winner.sub.status,
      inGracePeriod: winner.result.inGracePeriod,
      cancelAtPeriodEnd: winner.sub.cancelAtPeriodEnd,
      subscriptionId: winner.sub.id,
      currentPeriodEnd: winner.sub.currentPeriodEnd,
      nextBillingAt: winner.sub.nextBillingAt,
      gracePeriodEndsAt: winner.sub.gracePeriodEndsAt,
    };
  }

  // No granting subscription — return Free entitlements, keeping the latest
  // meaningful status for UI visibility.
  const latest = [...subscriptions].sort(
    (a, b) => subscriptionStatusPriority(b.status) - subscriptionStatusPriority(a.status)
  )[0]!;

  return {
    ...FREE_ENTITLEMENTS,
    status: latest.status,
    cancelAtPeriodEnd: latest.cancelAtPeriodEnd,
    subscriptionId: latest.id,
    currentPeriodEnd: latest.currentPeriodEnd,
    nextBillingAt: latest.nextBillingAt,
    gracePeriodEndsAt: latest.gracePeriodEndsAt,
  };
}
