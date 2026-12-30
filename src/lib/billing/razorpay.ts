import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

import { getEnv, isBillingEnabled } from "@/lib/env";

/**
 * Official Razorpay Subscriptions REST API adapter and signature verifier.
 *
 * Uses Node's built-in `fetch` and `crypto` (no extra SDK dependency):
 *  - Checkout signature: HMAC-SHA256(key_secret, `${paymentId}|${subscriptionId}`)
 *  - Webhook signature:  HMAC-SHA256(webhook_secret, rawBodyString)
 *  - Constant-time comparison via SHA-256 + `timingSafeEqual`
 *
 * Secrets are never logged or returned to clients.
 */

const RAZORPAY_API_BASE = "https://api.razorpay.com/v1";
const REQUEST_TIMEOUT_MS = 12_000;

export class RazorpayConfigError extends Error {
  constructor(message = "Razorpay billing is not configured on this deployment.") {
    super(message);
    this.name = "RazorpayConfigError";
  }
}

export class RazorpayApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string
  ) {
    super(message);
    this.name = "RazorpayApiError";
  }
}

function safeHexEqual(actualHex: string, expectedHex: string): boolean {
  const actual = createHash("sha256").update(actualHex.trim().toLowerCase()).digest();
  const expected = createHash("sha256").update(expectedHex.trim().toLowerCase()).digest();
  return timingSafeEqual(actual, expected);
}

/**
 * Verifies the checkout callback signature returned by Razorpay Checkout for
 * Subscriptions:
 *   HMAC-SHA256(key_secret, `${razorpay_payment_id}|${razorpay_subscription_id}`)
 */
export function verifySubscriptionPaymentSignature(params: {
  paymentId: string;
  subscriptionId: string;
  signature: string;
  keySecret: string;
}): boolean {
  const { paymentId, subscriptionId, signature, keySecret } = params;
  if (!paymentId || !subscriptionId || !signature || !keySecret) return false;
  if (!/^[a-f0-9]{64}$/i.test(signature.trim())) return false;

  const expected = createHmac("sha256", keySecret)
    .update(`${paymentId}|${subscriptionId}`)
    .digest("hex");
  return safeHexEqual(signature, expected);
}

/**
 * Verifies the `X-Razorpay-Signature` header over the **raw, unparsed**
 * request body string.
 */
export function verifyWebhookSignature(params: {
  rawBody: string;
  signature: string;
  webhookSecret: string;
}): boolean {
  const { rawBody, signature, webhookSecret } = params;
  if (!rawBody || !signature || !webhookSecret) return false;
  if (!/^[a-f0-9]{64}$/i.test(signature.trim())) return false;

  const expected = createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
  return safeHexEqual(signature, expected);
}

export function hashPayload(rawBody: string): string {
  return createHash("sha256").update(rawBody).digest("hex");
}

/**
 * Basic replay-window check for webhooks carrying a `created_at` unix seconds
 * timestamp. Rejects events older than `maxAgeSeconds` ONLY when explicitly
 * opted in (note: Razorpay may retry legitimate failed webhooks for up to
 * 24 hours, so default tolerance is 24h while idempotency handles duplicates).
 */
export function isWithinWebhookWindow(
  createdAtUnix: number | undefined,
  nowMs: number = Date.now(),
  maxAgeSeconds = 24 * 60 * 60
): boolean {
  if (createdAtUnix === undefined) return true;
  if (!Number.isFinite(createdAtUnix) || createdAtUnix <= 0) return false;
  const ageSeconds = Math.abs(nowMs / 1000 - createdAtUnix);
  return ageSeconds <= maxAgeSeconds;
}

export const razorpaySubscriptionSchema = z.object({
  id: z.string().min(1),
  plan_id: z.string().min(1),
  status: z.string().min(1),
  current_start: z.number().nullable().optional(),
  current_end: z.number().nullable().optional(),
  charge_at: z.number().nullable().optional(),
  start_at: z.number().nullable().optional(),
  end_at: z.number().nullable().optional(),
  ended_at: z.number().nullable().optional(),
  quantity: z.number().optional(),
  notes: z.record(z.string(), z.unknown()).optional(),
  short_url: z.string().optional(),
});

export type RazorpaySubscription = z.infer<typeof razorpaySubscriptionSchema>;

export const razorpayPaymentSchema = z.object({
  id: z.string().min(1),
  amount: z.number().int().nonnegative(),
  currency: z.string().min(3).max(3),
  status: z.string().min(1),
  order_id: z.string().nullable().optional(),
  invoice_id: z.string().nullable().optional(),
  error_code: z.string().nullable().optional(),
  error_description: z.string().nullable().optional(),
  amount_refunded: z.number().int().nonnegative().optional(),
  created_at: z.number().optional(),
});

export type RazorpayPayment = z.infer<typeof razorpayPaymentSchema>;

export const razorpayWebhookPayloadSchema = z.object({
  entity: z.string().optional(),
  account_id: z.string().optional(),
  event: z.string().min(1),
  created_at: z.number().optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
});

export type RazorpayWebhookPayload = z.infer<typeof razorpayWebhookPayloadSchema>;

function requireCredentials(): {
  keyId: string;
  keySecret: string;
  mode: "test" | "live";
} {
  if (!isBillingEnabled()) {
    throw new RazorpayConfigError();
  }
  const env = getEnv();
  return {
    keyId: env.RAZORPAY_KEY_ID!,
    keySecret: env.RAZORPAY_KEY_SECRET!,
    mode: env.RAZORPAY_MODE,
  };
}

async function razorpayRequest<T>(
  path: string,
  init: { method: "GET" | "POST"; body?: Record<string, unknown> },
  schema: z.ZodType<T>
): Promise<T> {
  const { keyId, keySecret } = requireCredentials();
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${RAZORPAY_API_BASE}${path}`, {
      method: init.method,
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });

    const json: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const errorObj =
        json && typeof json === "object" && "error" in json
          ? (json as { error?: { code?: string; description?: string } }).error
          : undefined;
      throw new RazorpayApiError(
        errorObj?.description ?? `Razorpay request failed with status ${response.status}`,
        response.status,
        errorObj?.code
      );
    }

    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      throw new RazorpayApiError("Unexpected response format from Razorpay.", 502);
    }
    return parsed.data;
  } finally {
    clearTimeout(timer);
  }
}

export async function createRazorpaySubscription(params: {
  planId: string;
  totalCount: number;
  notes?: Record<string, string>;
}): Promise<RazorpaySubscription> {
  return razorpayRequest(
    "/subscriptions",
    {
      method: "POST",
      body: {
        plan_id: params.planId,
        total_count: params.totalCount,
        customer_notify: 1,
        notes: params.notes ?? {},
      },
    },
    razorpaySubscriptionSchema
  );
}

export async function fetchRazorpaySubscription(
  subscriptionId: string
): Promise<RazorpaySubscription> {
  return razorpayRequest(
    `/subscriptions/${encodeURIComponent(subscriptionId)}`,
    { method: "GET" },
    razorpaySubscriptionSchema
  );
}

export async function cancelRazorpaySubscription(
  subscriptionId: string,
  { cancelAtCycleEnd }: { cancelAtCycleEnd: boolean }
): Promise<RazorpaySubscription> {
  return razorpayRequest(
    `/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`,
    {
      method: "POST",
      body: {
        cancel_at_cycle_end: cancelAtCycleEnd ? 1 : 0,
      },
    },
    razorpaySubscriptionSchema
  );
}

export async function fetchRazorpayPayment(
  paymentId: string
): Promise<RazorpayPayment> {
  return razorpayRequest(
    `/payments/${encodeURIComponent(paymentId)}`,
    { method: "GET" },
    razorpayPaymentSchema
  );
}

export function getRazorpayPublicKeyId(): string | null {
  if (!isBillingEnabled()) return null;
  return getEnv().RAZORPAY_KEY_ID ?? null;
}
