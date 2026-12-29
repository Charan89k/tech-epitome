import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  isWithinWebhookWindow,
  verifySubscriptionPaymentSignature,
  verifyWebhookSignature,
} from "./razorpay";

const KEY_SECRET = "test_razorpay_key_secret_1234567890";
const WEBHOOK_SECRET = "test_razorpay_webhook_secret_1234567890";

describe("verifySubscriptionPaymentSignature", () => {
  it("accepts a valid official HMAC-SHA256 payment_id|subscription_id signature", () => {
    const paymentId = "pay_ABC123";
    const subscriptionId = "sub_XYZ789";
    const signature = createHmac("sha256", KEY_SECRET)
      .update(`${paymentId}|${subscriptionId}`)
      .digest("hex");

    expect(
      verifySubscriptionPaymentSignature({
        paymentId,
        subscriptionId,
        signature,
        keySecret: KEY_SECRET,
      })
    ).toBe(true);
  });

  it("rejects tampered payment ID, subscription ID, or secret", () => {
    const signature = createHmac("sha256", KEY_SECRET)
      .update("pay_ABC123|sub_XYZ789")
      .digest("hex");

    expect(
      verifySubscriptionPaymentSignature({
        paymentId: "pay_TAMPERED",
        subscriptionId: "sub_XYZ789",
        signature,
        keySecret: KEY_SECRET,
      })
    ).toBe(false);

    expect(
      verifySubscriptionPaymentSignature({
        paymentId: "pay_ABC123",
        subscriptionId: "sub_OTHER",
        signature,
        keySecret: KEY_SECRET,
      })
    ).toBe(false);

    expect(
      verifySubscriptionPaymentSignature({
        paymentId: "pay_ABC123",
        subscriptionId: "sub_XYZ789",
        signature,
        keySecret: "wrong_secret",
      })
    ).toBe(false);
  });

  it("rejects malformed or empty signatures", () => {
    expect(
      verifySubscriptionPaymentSignature({
        paymentId: "pay_1",
        subscriptionId: "sub_1",
        signature: "not-a-hex-digest",
        keySecret: KEY_SECRET,
      })
    ).toBe(false);
  });
});

describe("verifyWebhookSignature", () => {
  it("verifies raw JSON body exactly", () => {
    const rawBody = '{"event":"subscription.activated","payload":{}}';
    const signature = createHmac("sha256", WEBHOOK_SECRET)
      .update(rawBody)
      .digest("hex");

    expect(
      verifyWebhookSignature({ rawBody, signature, webhookSecret: WEBHOOK_SECRET })
    ).toBe(true);

    // Whitespace change alters HMAC and must be rejected.
    expect(
      verifyWebhookSignature({
        rawBody: rawBody + " ",
        signature,
        webhookSecret: WEBHOOK_SECRET,
      })
    ).toBe(false);
  });

  it("rejects forged signature or missing secret", () => {
    const rawBody = '{"event":"subscription.charged"}';
    const forged = "a".repeat(64);
    expect(
      verifyWebhookSignature({ rawBody, signature: forged, webhookSecret: WEBHOOK_SECRET })
    ).toBe(false);
    expect(
      verifyWebhookSignature({ rawBody, signature: forged, webhookSecret: "" })
    ).toBe(false);
  });
});

describe("isWithinWebhookWindow", () => {
  const nowMs = 1_700_000_000_000;
  it("accepts timestamps within 24h and rejects stale/future ones", () => {
    expect(isWithinWebhookWindow(1_700_000_000 - 3600, nowMs)).toBe(true);
    expect(isWithinWebhookWindow(1_700_000_000 - 48 * 3600, nowMs)).toBe(false);
    expect(isWithinWebhookWindow(1_700_000_000 + 48 * 3600, nowMs)).toBe(false);
    expect(isWithinWebhookWindow(undefined, nowMs)).toBe(true);
  });
});
