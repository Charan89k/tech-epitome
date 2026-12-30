import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { PaymentPurpose, SubscriptionStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { computeGracePeriodEnd, fromUnixSeconds } from "@/lib/billing/plans";
import {
  hashPayload,
  isWithinWebhookWindow,
  razorpayWebhookPayloadSchema,
  verifyWebhookSignature,
} from "@/lib/billing/razorpay";
import { mapRazorpayPaymentStatus, mapRazorpaySubscriptionStatus } from "@/services/billing";

export type WebhookResult =
  | { ok: true; status: "processed" | "duplicate" | "ignored"; eventId: string; eventType: string }
  | { ok: false; status: 400 | 401 | 500 | 503; error: string };

type RazorpaySubEntity = {
  id?: string;
  plan_id?: string;
  status?: string;
  current_start?: number | null;
  current_end?: number | null;
  charge_at?: number | null;
  ended_at?: number | null;
};

type RazorpayPaymentEntity = {
  id?: string;
  order_id?: string | null;
  invoice_id?: string | null;
  amount?: number;
  currency?: string;
  status?: string;
  error_code?: string | null;
  error_description?: string | null;
  amount_refunded?: number;
};

type RazorpayRefundEntity = {
  id?: string;
  payment_id?: string;
  amount?: number;
  currency?: string;
  status?: string;
};

/**
 * Verifies, deduplicates, and transactionally applies an official Razorpay
 * webhook event.
 *
 * Security invariants:
 *   1. Raw unparsed body HMAC-SHA256 verified against `RAZORPAY_WEBHOOK_SECRET`.
 *   2. Missing/invalid signature returns 401 before touching the DB.
 *   3. `BillingEvent.providerEventId` unique constraint prevents duplicate
 *      processing under retries or concurrent delivery.
 *   4. Only official Razorpay event names transition subscription/payment state.
 */
export async function processRazorpayWebhook(params: {
  rawBody: string;
  signature: string | null;
  eventIdHeader: string | null;
  now?: Date;
}): Promise<WebhookResult> {
  const env = getEnv();
  const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return { ok: false, status: 503, error: "Webhook secret is not configured." };
  }

  if (!params.signature) {
    return { ok: false, status: 401, error: "Missing X-Razorpay-Signature header." };
  }

  const valid = verifyWebhookSignature({
    rawBody: params.rawBody,
    signature: params.signature,
    webhookSecret,
  });
  if (!valid) {
    return { ok: false, status: 401, error: "Invalid webhook signature." };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(params.rawBody);
  } catch {
    return { ok: false, status: 400, error: "Malformed JSON body." };
  }

  const parsed = razorpayWebhookPayloadSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return { ok: false, status: 400, error: "Invalid Razorpay webhook payload." };
  }

  const payloadHash = hashPayload(params.rawBody);
  const eventId =
    params.eventIdHeader?.trim() || `${parsed.data.event}:${payloadHash.slice(0, 32)}`;
  const eventType = parsed.data.event;
  const now = params.now ?? new Date();

  if (!isWithinWebhookWindow(parsed.data.created_at, now.getTime())) {
    return { ok: false, status: 400, error: "Webhook event timestamp outside allowed window." };
  }

  // Idempotency gate: claim the event row once via unique constraint.
  let eventRowId: string;
  try {
    const created = await prisma.billingEvent.create({
      data: {
        provider: "RAZORPAY",
        providerEventId: eventId,
        eventType,
        status: "RECEIVED",
        payloadHash,
        receivedAt: now,
      },
      select: { id: true },
    });
    eventRowId = created.id;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { ok: true, status: "duplicate", eventId, eventType };
    }
    throw err;
  }

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const data = parsed.data.payload ?? {};
      const subEntity = (
        data.subscription as { entity?: RazorpaySubEntity } | undefined
      )?.entity;
      const paymentEntity = (
        data.payment as { entity?: RazorpayPaymentEntity } | undefined
      )?.entity;
      const refundEntity = (
        data.refund as { entity?: RazorpayRefundEntity } | undefined
      )?.entity;

      let matchedSubId: string | null = null;
      let ignored = false;

      if (eventType.startsWith("subscription.")) {
        if (!subEntity?.id) {
          ignored = true;
        } else {
          const localSub = await tx.subscription.findUnique({
            where: { providerSubscriptionId: subEntity.id },
          });
          if (!localSub) {
            ignored = true;
          } else {
            matchedSubId = localSub.id;
            const periodStart =
              fromUnixSeconds(subEntity.current_start) ?? localSub.currentPeriodStart;
            const periodEnd =
              fromUnixSeconds(subEntity.current_end) ?? localSub.currentPeriodEnd;
            const chargeAt = fromUnixSeconds(subEntity.charge_at);
            const endedAt = fromUnixSeconds(subEntity.ended_at);

            let nextStatus: SubscriptionStatus = localSub.status;
            let cancelAtPeriodEnd = localSub.cancelAtPeriodEnd;
            let cancelledAt = localSub.cancelledAt;
            let gracePeriodEndsAt = localSub.gracePeriodEndsAt;
            let resolvedEndedAt = endedAt ?? localSub.endedAt;

            switch (eventType) {
              case "subscription.authenticated":
              case "subscription.activated":
              case "subscription.resumed":
                nextStatus = "ACTIVE";
                gracePeriodEndsAt = null;
                break;
              case "subscription.charged":
                nextStatus = "ACTIVE";
                gracePeriodEndsAt = null;
                if (paymentEntity?.id && typeof paymentEntity.amount === "number") {
                  await upsertPayment(tx, {
                    userId: localSub.userId,
                    subscriptionId: localSub.id,
                    entity: paymentEntity,
                    purpose: localSub.startedAt
                      ? "SUBSCRIPTION_RENEWAL"
                      : "SUBSCRIPTION_INITIAL",
                    now,
                    eventType,
                  });
                }
                break;
              case "subscription.pending":
                nextStatus = "PENDING";
                gracePeriodEndsAt =
                  localSub.gracePeriodEndsAt ??
                  computeGracePeriodEnd(now, env.BILLING_GRACE_PERIOD_DAYS);
                break;
              case "subscription.halted":
                nextStatus = "PAST_DUE";
                gracePeriodEndsAt =
                  localSub.gracePeriodEndsAt ??
                  computeGracePeriodEnd(now, env.BILLING_GRACE_PERIOD_DAYS);
                break;
              case "subscription.paused":
                nextStatus = "PAUSED";
                break;
              case "subscription.cancelled":
                nextStatus = "CANCELLED";
                cancelledAt = cancelledAt ?? now;
                // Respect cancel-at-period-end if already recorded or period is future.
                cancelAtPeriodEnd =
                  localSub.cancelAtPeriodEnd ||
                  Boolean(periodEnd && periodEnd.getTime() > now.getTime());
                resolvedEndedAt = cancelAtPeriodEnd ? periodEnd : (endedAt ?? now);
                break;
              case "subscription.completed":
                nextStatus = "EXPIRED";
                resolvedEndedAt = endedAt ?? periodEnd ?? now;
                break;
              case "subscription.updated":
                nextStatus = subEntity.status
                  ? mapRazorpaySubscriptionStatus(subEntity.status, localSub.status)
                  : localSub.status;
                break;
              default:
                ignored = true;
            }

            if (!ignored) {
              await tx.subscription.update({
                where: { id: localSub.id },
                data: {
                  status: nextStatus,
                  startedAt:
                    localSub.startedAt ?? (nextStatus === "ACTIVE" ? now : null),
                  currentPeriodStart: periodStart,
                  currentPeriodEnd: periodEnd,
                  nextBillingAt:
                    nextStatus === "CANCELLED" || nextStatus === "EXPIRED"
                      ? null
                      : (chargeAt ?? localSub.nextBillingAt),
                  gracePeriodEndsAt,
                  cancelledAt,
                  cancelAtPeriodEnd,
                  endedAt: resolvedEndedAt,
                },
              });
            }
          }
        }
      } else if (
        eventType === "payment.authorized" ||
        eventType === "payment.captured" ||
        eventType === "payment.failed"
      ) {
        if (!paymentEntity?.id || typeof paymentEntity.amount !== "number") {
          ignored = true;
        } else {
          const existingPayment = await tx.payment.findUnique({
            where: { providerPaymentId: paymentEntity.id },
            include: { subscription: true },
          });
          if (existingPayment) {
            matchedSubId = existingPayment.subscriptionId;
            await upsertPayment(tx, {
              userId: existingPayment.userId,
              subscriptionId: existingPayment.subscriptionId,
              entity: paymentEntity,
              purpose: existingPayment.purpose,
              now,
              eventType,
            });
            if (eventType === "payment.failed" && existingPayment.subscription) {
              await tx.subscription.update({
                where: { id: existingPayment.subscription.id },
                data: {
                  status:
                    existingPayment.subscription.status === "ACTIVE"
                      ? "PAST_DUE"
                      : "PAYMENT_FAILED",
                  gracePeriodEndsAt:
                    existingPayment.subscription.gracePeriodEndsAt ??
                    computeGracePeriodEnd(now, env.BILLING_GRACE_PERIOD_DAYS),
                },
              });
            }
          } else {
            // Unlinked payment (e.g., race before checkout verify): record safely
            // without granting any entitlement.
            await upsertPayment(tx, {
              userId: null,
              subscriptionId: null,
              entity: paymentEntity,
              purpose: "SUBSCRIPTION_INITIAL",
              now,
              eventType,
            });
          }
        }
      } else if (eventType === "refund.processed" || eventType === "refund.failed") {
        if (!refundEntity?.payment_id) {
          ignored = true;
        } else {
          const existingPayment = await tx.payment.findUnique({
            where: { providerPaymentId: refundEntity.payment_id },
            include: { subscription: true },
          });
          if (!existingPayment) {
            ignored = true;
          } else {
            matchedSubId = existingPayment.subscriptionId;
            if (eventType === "refund.processed") {
              const refundedAmount = Math.min(
                existingPayment.amountMinor,
                (existingPayment.refundedAmountMinor ?? 0) + (refundEntity.amount ?? 0)
              );
              const fullRefund = refundedAmount >= existingPayment.amountMinor;
              await tx.payment.update({
                where: { id: existingPayment.id },
                data: {
                  refundedAmountMinor: refundedAmount,
                  status: fullRefund ? "REFUNDED" : existingPayment.status,
                  refundedAt: now,
                },
              });
              if (fullRefund && existingPayment.subscriptionId) {
                await tx.subscription.update({
                  where: { id: existingPayment.subscriptionId },
                  data: {
                    status: "REFUNDED",
                    refundedAt: now,
                    endedAt: now,
                    nextBillingAt: null,
                    gracePeriodEndsAt: null,
                    cancelAtPeriodEnd: false,
                  },
                });
              }
            }
          }
        }
      } else {
        ignored = true;
      }

      await tx.billingEvent.update({
        where: { id: eventRowId },
        data: {
          status: ignored ? "IGNORED" : "PROCESSED",
          subscriptionId: matchedSubId,
          processedAt: now,
        },
      });

      return ignored ? ("ignored" as const) : ("processed" as const);
    });

    return { ok: true, status: outcome, eventId, eventType };
  } catch (err) {
    const message = err instanceof Error ? err.message.slice(0, 500) : "Processing failed";
    await prisma.billingEvent.update({
      where: { id: eventRowId },
      data: {
        status: "FAILED",
        errorMessage: message,
        processedAt: new Date(),
      },
    });
    console.error("[billing-webhook] processing failed", { eventType, eventId, message });
    return { ok: false, status: 500, error: "Webhook processing failed." };
  }
}

async function upsertPayment(
  tx: Prisma.TransactionClient,
  params: {
    userId: string | null;
    subscriptionId: string | null;
    entity: RazorpayPaymentEntity;
    purpose: PaymentPurpose;
    now: Date;
    eventType: string;
  }
) {
  const status = mapRazorpayPaymentStatus(params.entity.status ?? "failed");
  const amount = params.entity.amount ?? 0;
  const currency = (params.entity.currency ?? "INR").toUpperCase();

  await tx.payment.upsert({
    where: { providerPaymentId: params.entity.id! },
    create: {
      userId: params.userId,
      subscriptionId: params.subscriptionId,
      provider: "RAZORPAY",
      providerPaymentId: params.entity.id!,
      providerOrderId: params.entity.order_id ?? null,
      providerInvoiceId: params.entity.invoice_id ?? null,
      amountMinor: amount,
      currency,
      status,
      purpose: params.purpose,
      failureCode: params.entity.error_code ?? null,
      failureReason: params.entity.error_description ?? null,
      refundedAmountMinor: params.entity.amount_refunded ?? 0,
      capturedAt: status === "CAPTURED" ? params.now : null,
      providerReference: {
        eventType: params.eventType,
        remoteStatus: params.entity.status ?? null,
      },
    },
    update: {
      status,
      providerOrderId: params.entity.order_id ?? undefined,
      providerInvoiceId: params.entity.invoice_id ?? undefined,
      failureCode: params.entity.error_code ?? undefined,
      failureReason: params.entity.error_description ?? undefined,
      refundedAmountMinor: params.entity.amount_refunded ?? undefined,
      capturedAt: status === "CAPTURED" ? params.now : undefined,
    },
  });
}
