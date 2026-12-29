import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  billingEventCreate,
  billingEventUpdate,
  subscriptionFindUnique,
  subscriptionUpdate,
  paymentFindUnique,
  paymentUpsert,
  paymentUpdate,
  tx,
} = vi.hoisted(() => {
  const billingEventCreate = vi.fn();
  const billingEventUpdate = vi.fn();
  const subscriptionFindUnique = vi.fn();
  const subscriptionUpdate = vi.fn();
  const paymentFindUnique = vi.fn();
  const paymentUpsert = vi.fn();
  const paymentUpdate = vi.fn();
  const tx = {
    subscription: { findUnique: subscriptionFindUnique, update: subscriptionUpdate },
    payment: { findUnique: paymentFindUnique, upsert: paymentUpsert, update: paymentUpdate },
    billingEvent: { update: billingEventUpdate },
  };
  return {
    billingEventCreate,
    billingEventUpdate,
    subscriptionFindUnique,
    subscriptionUpdate,
    paymentFindUnique,
    paymentUpsert,
    paymentUpdate,
    tx,
  };
});

vi.mock("@/lib/db", () => ({
  prisma: {
    billingEvent: { create: billingEventCreate, update: billingEventUpdate },
    $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
  },
}));

vi.mock("@/lib/env", () => ({
  getEnv: () => ({
    RAZORPAY_WEBHOOK_SECRET: "whsec_test_secret_1234567890",
    BILLING_GRACE_PERIOD_DAYS: 3,
  }),
  isBillingEnabled: () => true,
}));

import { Prisma } from "@/generated/prisma/client";
import { processRazorpayWebhook } from "./billing-webhooks";

const SECRET = "whsec_test_secret_1234567890";

function sign(rawBody: string) {
  return createHmac("sha256", SECRET).update(rawBody).digest("hex");
}

describe("processRazorpayWebhook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    billingEventCreate.mockResolvedValue({ id: "evt_row_1" });
    billingEventUpdate.mockResolvedValue({});
  });

  it("rejects missing or invalid signatures before touching the DB", async () => {
    const body = JSON.stringify({ event: "subscription.activated", payload: {} });
    expect(
      await processRazorpayWebhook({
        rawBody: body,
        signature: null,
        eventIdHeader: "evt_1",
      })
    ).toEqual({
      ok: false,
      status: 401,
      error: "Missing X-Razorpay-Signature header.",
    });

    expect(
      await processRazorpayWebhook({
        rawBody: body,
        signature: "0".repeat(64),
        eventIdHeader: "evt_1",
      })
    ).toEqual({
      ok: false,
      status: 401,
      error: "Invalid webhook signature.",
    });
    expect(billingEventCreate).not.toHaveBeenCalled();
  });

  it("deduplicates replayed webhook events cleanly", async () => {
    const err = new Prisma.PrismaClientKnownRequestError("Unique", {
      code: "P2002",
      clientVersion: "7.0.0",
    });
    billingEventCreate.mockRejectedValueOnce(err);

    const body = JSON.stringify({ event: "subscription.activated", payload: {} });
    const result = await processRazorpayWebhook({
      rawBody: body,
      signature: sign(body),
      eventIdHeader: "evt_dup_1",
    });

    expect(result).toEqual({
      ok: true,
      status: "duplicate",
      eventId: "evt_dup_1",
      eventType: "subscription.activated",
    });
    expect(subscriptionUpdate).not.toHaveBeenCalled();
  });

  it("activates subscription and records renewal payment on subscription.charged", async () => {
    subscriptionFindUnique.mockResolvedValue({
      id: "sub_local_1",
      userId: "user_1",
      status: "CREATED",
      startedAt: null,
      currentPeriodStart: null,
      currentPeriodEnd: null,
      nextBillingAt: null,
      gracePeriodEndsAt: null,
      cancelledAt: null,
      endedAt: null,
      cancelAtPeriodEnd: false,
    });
    subscriptionUpdate.mockResolvedValue({});
    paymentUpsert.mockResolvedValue({});

    const nowSec = Math.floor(Date.now() / 1000);
    const body = JSON.stringify({
      event: "subscription.charged",
      created_at: nowSec,
      payload: {
        subscription: {
          entity: {
            id: "sub_rzp_1",
            status: "active",
            current_start: nowSec,
            current_end: nowSec + 30 * 86400,
            charge_at: nowSec + 30 * 86400,
          },
        },
        payment: {
          entity: {
            id: "pay_rzp_1",
            amount: 19900,
            currency: "INR",
            status: "captured",
          },
        },
      },
    });

    const result = await processRazorpayWebhook({
      rawBody: body,
      signature: sign(body),
      eventIdHeader: "evt_charged_1",
    });

    expect(result.ok).toBe(true);
    expect(subscriptionUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "sub_local_1" },
        data: expect.objectContaining({ status: "ACTIVE" }),
      })
    );
    expect(paymentUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { providerPaymentId: "pay_rzp_1" },
      })
    );
  });

  it("revokes subscription on full refund.processed", async () => {
    paymentFindUnique.mockResolvedValue({
      id: "pay_local_1",
      subscriptionId: "sub_local_1",
      amountMinor: 19900,
      refundedAmountMinor: 0,
      status: "CAPTURED",
    });

    const body = JSON.stringify({
      event: "refund.processed",
      created_at: Math.floor(Date.now() / 1000),
      payload: {
        refund: {
          entity: {
            id: "rfnd_1",
            payment_id: "pay_rzp_1",
            amount: 19900,
            currency: "INR",
            status: "processed",
          },
        },
      },
    });

    const result = await processRazorpayWebhook({
      rawBody: body,
      signature: sign(body),
      eventIdHeader: "evt_refund_1",
    });

    expect(result.ok).toBe(true);
    expect(paymentUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "pay_local_1" },
        data: expect.objectContaining({ status: "REFUNDED", refundedAmountMinor: 19900 }),
      })
    );
    expect(subscriptionUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "sub_local_1" },
        data: expect.objectContaining({ status: "REFUNDED" }),
      })
    );
  });
});
