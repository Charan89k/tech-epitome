import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/session";
import { RATE_LIMITS, rateLimit } from "@/lib/rate-limit";
import { BillingError, startSubscriptionCheckout } from "@/services/billing";

export const dynamic = "force-dynamic";

const checkoutSchema = z.object({
  planKey: z.string().trim().min(1).max(64),
});

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Please sign in to subscribe." }, { status: 401 });
  }

  const limit = await rateLimit(`billing:checkout:${user.id}`, RATE_LIMITS.BILLING_CHECKOUT);
  if (!limit.success) {
    return NextResponse.json(
      { error: "Too many checkout attempts. Please try again later." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please select a valid plan." }, { status: 400 });
  }

  try {
    const result = await startSubscriptionCheckout(user, parsed.data.planKey);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof BillingError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    console.error("[billing/checkout] failed", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Unable to initiate checkout right now." },
      { status: 500 }
    );
  }
}
