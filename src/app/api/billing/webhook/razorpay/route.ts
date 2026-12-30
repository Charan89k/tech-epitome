import { NextResponse, type NextRequest } from "next/server";

import { RATE_LIMITS, rateLimit } from "@/lib/rate-limit";
import { clientIpFromHeaders } from "@/lib/request-context";
import { processRazorpayWebhook } from "@/services/billing-webhooks";

export const dynamic = "force-dynamic";

const MAX_WEBHOOK_BYTES = 512 * 1024;

export async function POST(request: NextRequest) {
  const ip = clientIpFromHeaders(request.headers);
  const limit = await rateLimit(`billing:webhook:${ip}`, RATE_LIMITS.BILLING_WEBHOOK);
  if (!limit.success) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_WEBHOOK_BYTES) {
    return NextResponse.json({ error: "Payload too large." }, { status: 413 });
  }

  // CRITICAL: Read the raw, unparsed body string for HMAC-SHA256 verification.
  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_WEBHOOK_BYTES) {
    return NextResponse.json({ error: "Payload too large." }, { status: 413 });
  }

  const result = await processRazorpayWebhook({
    rawBody,
    signature: request.headers.get("x-razorpay-signature"),
    eventIdHeader: request.headers.get("x-razorpay-event-id"),
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(
    { ok: true, status: result.status, eventType: result.eventType },
    { status: 200 }
  );
}
