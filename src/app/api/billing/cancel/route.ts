import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/session";
import { RATE_LIMITS, rateLimit } from "@/lib/rate-limit";
import { BillingError, cancelUserSubscription } from "@/services/billing";

export const dynamic = "force-dynamic";

const cancelSchema = z.object({
  subscriptionId: z.string().min(1).max(120),
  atPeriodEnd: z.boolean().optional().default(true),
});

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }

  const limit = await rateLimit(`billing:cancel:${user.id}`, RATE_LIMITS.BILLING_CANCEL);
  if (!limit.success) {
    return NextResponse.json(
      { error: "Too many cancellation attempts. Please try again later." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = cancelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid cancellation request." }, { status: 400 });
  }

  try {
    const result = await cancelUserSubscription(user, parsed.data.subscriptionId, {
      atPeriodEnd: parsed.data.atPeriodEnd,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof BillingError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    console.error("[billing/cancel] failed", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Unable to cancel subscription right now." },
      { status: 500 }
    );
  }
}
