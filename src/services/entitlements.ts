import "server-only";

import { cache } from "react";

import { prisma } from "@/lib/db";
import {
  FREE_ENTITLEMENTS,
  resolveUserEntitlements,
  type UserEntitlements,
} from "@/lib/billing/entitlements";

export type { UserEntitlements } from "@/lib/billing/entitlements";

/**
 * Authoritative, request-cached entitlement lookup backed by PostgreSQL.
 * Safe to call multiple times in a single server render pass (one DB query).
 */
export const getUserEntitlements = cache(
  async (userId: string | null | undefined): Promise<UserEntitlements> => {
    if (!userId) return FREE_ENTITLEMENTS;

    const subscriptions = await prisma.subscription.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        status: true,
        currentPeriodStart: true,
        currentPeriodEnd: true,
        nextBillingAt: true,
        gracePeriodEndsAt: true,
        cancelledAt: true,
        endedAt: true,
        cancelAtPeriodEnd: true,
        refundedAt: true,
        plan: {
          select: {
            key: true,
            name: true,
            isPaid: true,
            adFree: true,
          },
        },
      },
    });

    return resolveUserEntitlements(
      subscriptions.map((sub) => ({
        id: sub.id,
        status: sub.status,
        planKey: sub.plan.key,
        planName: sub.plan.name,
        isPaid: sub.plan.isPaid,
        adFree: sub.plan.adFree,
        currentPeriodStart: sub.currentPeriodStart,
        currentPeriodEnd: sub.currentPeriodEnd,
        nextBillingAt: sub.nextBillingAt,
        gracePeriodEndsAt: sub.gracePeriodEndsAt,
        cancelledAt: sub.cancelledAt,
        endedAt: sub.endedAt,
        cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
        refundedAt: sub.refundedAt,
      }))
    );
  }
);

export async function isPaidUser(user: { id: string } | null | undefined): Promise<boolean> {
  if (!user?.id) return false;
  return (await getUserEntitlements(user.id)).isPaid;
}

export async function isAdFree(user: { id: string; role?: string } | null | undefined): Promise<boolean> {
  // Platform admins never see ads.
  if (user?.role === "ADMIN") return true;
  if (!user?.id) return false;
  return (await getUserEntitlements(user.id)).isAdFree;
}

export async function getSubscriptionStatus(user: { id: string } | null | undefined) {
  return getUserEntitlements(user?.id);
}
