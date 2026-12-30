import type { BillingInterval, SubscriptionStatus } from "@/generated/prisma/enums";

export const PLAN_KEYS = {
  FREE: "free",
  PRO_MONTHLY: "learn_pro_monthly",
  PRO_ANNUAL: "learn_pro_annual",
} as const;

export const DEFAULT_CURRENCY = "INR";

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  CREATED: "Initiated",
  PENDING: "Payment pending",
  AUTHENTICATION_REQUIRED: "Authentication required",
  ACTIVE: "Active",
  PAYMENT_FAILED: "Payment failed",
  PAST_DUE: "Past due",
  PAUSED: "Paused",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
  REFUNDED: "Refunded",
};

export const INTERVAL_LABELS: Record<BillingInterval, string> = {
  MONTHLY: "Monthly",
  ANNUAL: "Annual",
};

/**
 * Formats integer minor currency units (e.g., paise for INR, cents for USD)
 * without floating-point rounding drift. Returns null when no price has been
 * configured by an operator.
 */
export function formatMinorAmount(
  amountMinor: number | null | undefined,
  currency: string = DEFAULT_CURRENCY
): string | null {
  if (amountMinor === null || amountMinor === undefined || !Number.isInteger(amountMinor)) {
    return null;
  }
  const major = amountMinor / 100;
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: amountMinor % 100 === 0 ? 0 : 2,
    }).format(major);
  } catch {
    return `${currency} ${major.toFixed(2)}`;
  }
}

export function isPlanPurchasable(plan: {
  isPaid: boolean;
  active: boolean;
  priceMinor: number | null;
  providerPlanId: string | null;
}): boolean {
  return (
    plan.isPaid &&
    plan.active &&
    typeof plan.priceMinor === "number" &&
    plan.priceMinor > 0 &&
    Boolean(plan.providerPlanId?.trim())
  );
}

/**
 * Computes the end of the grace period after a renewal payment failure.
 * Uses the configured `BILLING_GRACE_PERIOD_DAYS` (default 3 days).
 */
export function computeGracePeriodEnd(from: Date, gracePeriodDays: number): Date {
  const safeDays = Math.max(0, Math.min(30, Math.floor(gracePeriodDays)));
  return new Date(from.getTime() + safeDays * 24 * 60 * 60 * 1000);
}

/** Converts Razorpay unix seconds timestamp to Date safely. */
export function fromUnixSeconds(value: number | null | undefined): Date | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  return new Date(value * 1000);
}

/** Checks whether an incoming plan interval is supported. */
export function isValidInterval(value: unknown): value is BillingInterval {
  return value === "MONTHLY" || value === "ANNUAL";
}

/** Priority order when resolving a user's most relevant subscription row. */
const STATUS_PRIORITY: Record<SubscriptionStatus, number> = {
  ACTIVE: 100,
  PAST_DUE: 90,
  PENDING: 80,
  CANCELLED: 70,
  PAUSED: 60,
  PAYMENT_FAILED: 50,
  AUTHENTICATION_REQUIRED: 40,
  CREATED: 30,
  EXPIRED: 20,
  REFUNDED: 10,
};

export function subscriptionStatusPriority(status: SubscriptionStatus): number {
  return STATUS_PRIORITY[status] ?? 0;
}
