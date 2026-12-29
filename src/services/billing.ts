import "server-only";

import { z } from "zod";

import type {
  BillingInterval,
  PaymentStatus,
  SubscriptionStatus,
} from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { getEnv, isBillingEnabled } from "@/lib/env";
import {
  computeGracePeriodEnd,
  fromUnixSeconds,
  isPlanPurchasable,
} from "@/lib/billing/plans";
import {
  RazorpayApiError,
  RazorpayConfigError,
  cancelRazorpaySubscription,
  createRazorpaySubscription,
  fetchRazorpayPayment,
  fetchRazorpaySubscription,
  getRazorpayPublicKeyId,
  verifySubscriptionPaymentSignature,
} from "@/lib/billing/razorpay";
import { getUserEntitlements } from "@/services/entitlements";

export class BillingError extends Error {
  constructor(
    public readonly code:
      | "disabled"
      | "not_found"
      | "forbidden"
      | "invalid"
      | "already_subscribed"
      | "unconfigured_plan"
      | "signature_invalid"
      | "provider_error",
    message: string,
    public readonly status: number = 400
  ) {
    super(message);
    this.name = "BillingError";
  }
}

export function mapRazorpaySubscriptionStatus(
  raw: string,
  fallback: SubscriptionStatus = "PENDING"
): SubscriptionStatus {
  switch (raw.toLowerCase()) {
    case "created":
      return "CREATED";
    case "authenticated":
      return "ACTIVE";
    case "active":
      return "ACTIVE";
    case "pending":
      return "PENDING";
    case "halted":
      return "PAST_DUE";
    case "paused":
      return "PAUSED";
    case "cancelled":
      return "CANCELLED";
    case "completed":
    case "expired":
      return "EXPIRED";
    default:
      return fallback;
  }
}

export function mapRazorpayPaymentStatus(raw: string): PaymentStatus {
  switch (raw.toLowerCase()) {
    case "created":
      return "CREATED";
    case "authorized":
      return "AUTHORIZED";
    case "captured":
      return "CAPTURED";
    case "refunded":
      return "REFUNDED";
    case "failed":
    default:
      return "FAILED";
  }
}

export type PublicPlan = {
  id: string;
  key: string;
  name: string;
  description: string;
  interval: BillingInterval | null;
  priceMinor: number | null;
  currency: string;
  isPaid: boolean;
  adFree: boolean;
  purchasable: boolean;
  features: string[];
};

export async function listActivePlans(): Promise<PublicPlan[]> {
  const plans = await prisma.subscriptionPlan.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      key: true,
      name: true,
      description: true,
      interval: true,
      priceMinor: true,
      currency: true,
      isPaid: true,
      adFree: true,
      active: true,
      providerPlanId: true,
      features: true,
    },
  });

  return plans.map((plan) => ({
    id: plan.id,
    key: plan.key,
    name: plan.name,
    description: plan.description,
    interval: plan.interval,
    priceMinor: plan.priceMinor,
    currency: plan.currency,
    isPaid: plan.isPaid,
    adFree: plan.adFree,
    purchasable: isPlanPurchasable(plan),
    features: plan.features,
  }));
}

export async function startSubscriptionCheckout(
  user: { id: string; email: string; name: string | null },
  planKey: string
) {
  if (!isBillingEnabled()) {
    throw new BillingError(
      "disabled",
      "Paid subscriptions are not enabled on this deployment yet.",
      503
    );
  }

  const plan = await prisma.subscriptionPlan.findUnique({
    where: { key: planKey },
  });

  if (!plan || !plan.active || !plan.isPaid) {
    throw new BillingError("not_found", "Selected plan is not available.", 404);
  }

  if (!isPlanPurchasable(plan) || !plan.providerPlanId || !plan.priceMinor) {
    throw new BillingError(
      "unconfigured_plan",
      "This plan's pricing or payment provider ID has not been configured yet.",
      409
    );
  }

  const entitlements = await getUserEntitlements(user.id);
  if (entitlements.isPaid && entitlements.planKey === plan.key && !entitlements.cancelAtPeriodEnd) {
    throw new BillingError(
      "already_subscribed",
      "You already have an active subscription to this plan.",
      409
    );
  }

  const env = getEnv();
  const totalCount =
    plan.interval === "ANNUAL"
      ? env.RAZORPAY_ANNUAL_TOTAL_COUNT
      : env.RAZORPAY_MONTHLY_TOTAL_COUNT;

  let razorpaySub;
  try {
    razorpaySub = await createRazorpaySubscription({
      planId: plan.providerPlanId,
      totalCount,
      notes: {
        userId: user.id,
        planKey: plan.key,
      },
    });
  } catch (err) {
    if (err instanceof RazorpayConfigError) {
      throw new BillingError("disabled", err.message, 503);
    }
    if (err instanceof RazorpayApiError) {
      throw new BillingError("provider_error", err.message, 502);
    }
    throw err;
  }

  const subscription = await prisma.subscription.create({
    data: {
      userId: user.id,
      planId: plan.id,
      provider: "RAZORPAY",
      providerSubscriptionId: razorpaySub.id,
      status: "CREATED",
      metadata: {
        planKey: plan.key,
        mode: env.RAZORPAY_MODE,
      },
    },
    select: {
      id: true,
      providerSubscriptionId: true,
    },
  });

  return {
    keyId: getRazorpayPublicKeyId()!,
    mode: env.RAZORPAY_MODE,
    subscriptionId: subscription.id,
    razorpaySubscriptionId: subscription.providerSubscriptionId,
    planKey: plan.key,
    planName: plan.name,
    amountMinor: plan.priceMinor,
    currency: plan.currency,
    prefill: {
      name: user.name ?? "",
      email: user.email,
    },
  };
}

export const verifyCheckoutSchema = z.object({
  razorpay_payment_id: z.string().min(4).max(120),
  razorpay_subscription_id: z.string().min(4).max(120),
  razorpay_signature: z.string().min(16).max(256),
});

/**
 * Verifies the client checkout callback against:
 *   1. Local subscription ownership (`userId === user.id`)
 *   2. Official HMAC-SHA256 signature (`paymentId|subscriptionId`)
 *   3. Authoritative Razorpay subscription & payment API state
 *   4. Plan ID, amount, and currency matching the DB plan
 *
 * A frontend callback alone never activates a subscription.
 */
export async function verifySubscriptionCheckout(
  user: { id: string },
  rawInput: unknown
) {
  if (!isBillingEnabled()) {
    throw new BillingError("disabled", "Billing is not enabled on this deployment.", 503);
  }
  const parsed = verifyCheckoutSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new BillingError("invalid", "Invalid payment verification payload.", 400);
  }

  const { razorpay_payment_id, razorpay_subscription_id, razorpay_signature } =
    parsed.data;

  const localSub = await prisma.subscription.findUnique({
    where: { providerSubscriptionId: razorpay_subscription_id },
    include: { plan: true },
  });

  if (!localSub) {
    throw new BillingError("not_found", "Subscription not found.", 404);
  }
  if (localSub.userId !== user.id) {
    throw new BillingError("forbidden", "You do not own this subscription.", 403);
  }

  const env = getEnv();
  const signatureOk = verifySubscriptionPaymentSignature({
    paymentId: razorpay_payment_id,
    subscriptionId: razorpay_subscription_id,
    signature: razorpay_signature,
    keySecret: env.RAZORPAY_KEY_SECRET!,
  });

  if (!signatureOk) {
    throw new BillingError(
      "signature_invalid",
      "Payment signature verification failed.",
      400
    );
  }

  // Independently verify authoritative state from Razorpay's API.
  let remoteSub;
  let remotePayment;
  try {
    [remoteSub, remotePayment] = await Promise.all([
      fetchRazorpaySubscription(razorpay_subscription_id),
      fetchRazorpayPayment(razorpay_payment_id),
    ]);
  } catch (err) {
    if (err instanceof RazorpayApiError) {
      throw new BillingError("provider_error", err.message, 502);
    }
    throw err;
  }

  if (localSub.plan.providerPlanId && remoteSub.plan_id !== localSub.plan.providerPlanId) {
    throw new BillingError(
      "invalid",
      "Provider plan mismatch. Entitlement was not granted.",
      400
    );
  }
  if (
    localSub.plan.priceMinor !== null &&
    (remotePayment.amount !== localSub.plan.priceMinor ||
      remotePayment.currency.toUpperCase() !== localSub.plan.currency.toUpperCase())
  ) {
    throw new BillingError(
      "invalid",
      "Payment amount or currency did not match the selected plan.",
      400
    );
  }

  const paymentStatus = mapRazorpayPaymentStatus(remotePayment.status);
  const subStatus = mapRazorpaySubscriptionStatus(remoteSub.status, "PENDING");
  const now = new Date();
  const currentPeriodStart = fromUnixSeconds(remoteSub.current_start) ?? localSub.currentPeriodStart;
  const currentPeriodEnd = fromUnixSeconds(remoteSub.current_end) ?? localSub.currentPeriodEnd;
  const nextBillingAt = fromUnixSeconds(remoteSub.charge_at) ?? localSub.nextBillingAt;

  // Only grant ACTIVE if the payment itself is authorized/captured AND Razorpay
  // reports active/authenticated.
  const grantable =
    (paymentStatus === "CAPTURED" || paymentStatus === "AUTHORIZED") &&
    (remoteSub.status.toLowerCase() === "active" ||
      remoteSub.status.toLowerCase() === "authenticated");

  const finalStatus: SubscriptionStatus = grantable
    ? "ACTIVE"
    : paymentStatus === "FAILED"
      ? "PAYMENT_FAILED"
      : subStatus;

  const updated = await prisma.$transaction(async (tx) => {
    await tx.payment.upsert({
      where: { providerPaymentId: remotePayment.id },
      create: {
        userId: user.id,
        subscriptionId: localSub.id,
        provider: "RAZORPAY",
        providerPaymentId: remotePayment.id,
        providerOrderId: remotePayment.order_id ?? null,
        providerInvoiceId: remotePayment.invoice_id ?? null,
        amountMinor: remotePayment.amount,
        currency: remotePayment.currency.toUpperCase(),
        status: paymentStatus,
        purpose: "SUBSCRIPTION_INITIAL",
        failureCode: remotePayment.error_code ?? null,
        failureReason: remotePayment.error_description ?? null,
        capturedAt: paymentStatus === "CAPTURED" ? now : null,
        providerReference: {
          verifiedVia: "checkout_and_api",
          remoteStatus: remotePayment.status,
        },
      },
      update: {
        status: paymentStatus,
        providerOrderId: remotePayment.order_id ?? undefined,
        providerInvoiceId: remotePayment.invoice_id ?? undefined,
        capturedAt: paymentStatus === "CAPTURED" ? now : undefined,
      },
    });

    return tx.subscription.update({
      where: { id: localSub.id },
      data: {
        status: finalStatus,
        startedAt: localSub.startedAt ?? (grantable ? now : null),
        currentPeriodStart,
        currentPeriodEnd,
        nextBillingAt,
        gracePeriodEndsAt:
          finalStatus === "PAYMENT_FAILED"
            ? computeGracePeriodEnd(now, env.BILLING_GRACE_PERIOD_DAYS)
            : grantable
              ? null
              : localSub.gracePeriodEndsAt,
      },
      select: {
        id: true,
        status: true,
        currentPeriodEnd: true,
        nextBillingAt: true,
      },
    });
  });

  return {
    subscriptionId: updated.id,
    status: updated.status,
    activated: updated.status === "ACTIVE",
    currentPeriodEnd: updated.currentPeriodEnd,
    nextBillingAt: updated.nextBillingAt,
  };
}

export async function cancelUserSubscription(
  user: { id: string; email: string },
  subscriptionId: string,
  { atPeriodEnd = true }: { atPeriodEnd?: boolean } = {}
) {
  if (!isBillingEnabled()) {
    throw new BillingError("disabled", "Billing is not enabled on this deployment.", 503);
  }

  const sub = await prisma.subscription.findUnique({
    where: { id: subscriptionId },
    include: { plan: true },
  });

  if (!sub) {
    throw new BillingError("not_found", "Subscription not found.", 404);
  }
  if (sub.userId !== user.id) {
    throw new BillingError("forbidden", "You do not own this subscription.", 403);
  }
  if (sub.status === "CANCELLED" || sub.status === "EXPIRED" || sub.status === "REFUNDED") {
    throw new BillingError("invalid", "This subscription is already ended or cancelled.", 409);
  }

  let remoteSub;
  try {
    remoteSub = await cancelRazorpaySubscription(sub.providerSubscriptionId, {
      cancelAtCycleEnd: atPeriodEnd,
    });
  } catch (err) {
    if (err instanceof RazorpayApiError) {
      throw new BillingError("provider_error", err.message, 502);
    }
    throw err;
  }

  const now = new Date();
  const periodEnd = fromUnixSeconds(remoteSub.current_end) ?? sub.currentPeriodEnd;

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.subscription.update({
      where: { id: sub.id },
      data: {
        status: "CANCELLED",
        cancelledAt: now,
        cancelAtPeriodEnd: atPeriodEnd,
        endedAt: atPeriodEnd ? periodEnd : now,
        nextBillingAt: null,
        currentPeriodEnd: periodEnd,
      },
      select: {
        id: true,
        status: true,
        cancelledAt: true,
        cancelAtPeriodEnd: true,
        endedAt: true,
        currentPeriodEnd: true,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: user.id,
        actorEmail: user.email,
        action: "subscription.cancelled",
        entity: "subscription",
        entityId: sub.id,
        summary: atPeriodEnd
          ? `User requested cancellation at period end (${sub.plan.key})`
          : `User requested immediate cancellation (${sub.plan.key})`,
      },
    });

    return row;
  });

  return updated;
}

export async function getUserBillingSummary(userId: string) {
  const [entitlements, subscriptions, payments, plans] = await Promise.all([
    getUserEntitlements(userId),
    prisma.subscription.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: {
        plan: {
          select: {
            key: true,
            name: true,
            interval: true,
            priceMinor: true,
            currency: true,
            isPaid: true,
            adFree: true,
          },
        },
      },
    }),
    prisma.payment.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        providerPaymentId: true,
        amountMinor: true,
        currency: true,
        status: true,
        purpose: true,
        receiptUrl: true,
        failureReason: true,
        refundedAmountMinor: true,
        capturedAt: true,
        refundedAt: true,
        createdAt: true,
      },
    }),
    listActivePlans(),
  ]);

  return {
    billingEnabled: isBillingEnabled(),
    mode: getEnv().RAZORPAY_MODE,
    gracePeriodDays: getEnv().BILLING_GRACE_PERIOD_DAYS,
    entitlements,
    currentSubscription: subscriptions[0] ?? null,
    subscriptions,
    payments,
    plans,
  };
}

// --- Platform Admin billing queries & audited mutations ----------------------

export async function getAdminBillingOverview() {
  const [
    byStatus,
    paymentsCount,
    failedPayments,
    capturedRevenue,
    webhookFailures,
    webhooksTotal,
    plans,
    recentSubscriptions,
    recentPayments,
    recentEvents,
  ] = await prisma.$transaction([
    prisma.subscription.groupBy({
      by: ["status"],
      orderBy: { status: "asc" },
      _count: { _all: true },
    }),
    prisma.payment.count(),
    prisma.payment.count({ where: { status: "FAILED" } }),
    prisma.payment.groupBy({
      by: ["currency"],
      orderBy: { currency: "asc" },
      where: { status: "CAPTURED" },
      _sum: { amountMinor: true, refundedAmountMinor: true },
    }),
    prisma.billingEvent.count({ where: { status: "FAILED" } }),
    prisma.billingEvent.count(),
    prisma.subscriptionPlan.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
    prisma.subscription.findMany({
      orderBy: { updatedAt: "desc" },
      take: 25,
      include: {
        user: { select: { email: true, name: true } },
        plan: { select: { key: true, name: true, interval: true, priceMinor: true, currency: true } },
      },
    }),
    prisma.payment.findMany({
      orderBy: { createdAt: "desc" },
      take: 25,
      include: {
        user: { select: { email: true } },
      },
    }),
    prisma.billingEvent.findMany({
      orderBy: { receivedAt: "desc" },
      take: 30,
    }),
  ]);

  const statusCounts: Record<string, number> = {};
  for (const row of byStatus) {
    statusCounts[row.status] =
      typeof row._count === "object" && row._count ? (row._count._all ?? 0) : 0;
  }

  return {
    billingEnabled: isBillingEnabled(),
    mode: getEnv().RAZORPAY_MODE,
    gracePeriodDays: getEnv().BILLING_GRACE_PERIOD_DAYS,
    statusCounts,
    payments: {
      total: paymentsCount,
      failed: failedPayments,
      revenueByCurrency: capturedRevenue.map((row) => ({
        currency: row.currency,
        grossMinor: row._sum?.amountMinor ?? 0,
        refundedMinor: row._sum?.refundedAmountMinor ?? 0,
      })),
    },
    webhooks: {
      total: webhooksTotal,
      failed: webhookFailures,
    },
    plans,
    recentSubscriptions,
    recentPayments,
    recentEvents,
  };
}

export const updatePlanInputSchema = z.object({
  planId: z.string().min(1),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().min(4).max(400),
  priceMinor: z.number().int().positive().max(100_000_000).nullable(),
  currency: z.string().trim().toUpperCase().length(3),
  providerPlanId: z.string().trim().max(120).nullable(),
  active: z.boolean(),
});

export async function adminUpdatePlan(
  actor: { id: string; email: string },
  rawInput: unknown
) {
  const parsed = updatePlanInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new BillingError("invalid", "Invalid plan settings.", 400);
  }
  const input = parsed.data;
  const existing = await prisma.subscriptionPlan.findUnique({
    where: { id: input.planId },
  });
  if (!existing) throw new BillingError("not_found", "Plan not found.", 404);

  if (!existing.isPaid && (input.priceMinor !== null || input.providerPlanId)) {
    throw new BillingError(
      "invalid",
      "The free plan cannot carry a price or provider plan ID.",
      400
    );
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.subscriptionPlan.update({
      where: { id: existing.id },
      data: {
        name: input.name,
        description: input.description,
        priceMinor: existing.isPaid ? input.priceMinor : null,
        currency: input.currency,
        providerPlanId: existing.isPaid ? (input.providerPlanId || null) : null,
        active: input.active,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        actorEmail: actor.email,
        action: "billing.plan.updated",
        entity: "subscription_plan",
        entityId: existing.id,
        summary: `Updated plan ${existing.key}: active=${input.active}, priceMinor=${updated.priceMinor ?? "unset"} ${updated.currency}`,
      },
    });

    return updated;
  });
}
