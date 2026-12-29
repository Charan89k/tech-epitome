-- Additive monetization, subscription and billing migration.
-- Preserves all existing users, courses, submissions, achievements and Campus data.
-- None of these tables are granted to `te_tenant`, keeping personal Learn billing
-- isolated from every institution and Campus workspace.

-- CreateEnum
CREATE TYPE "BillingProvider" AS ENUM ('RAZORPAY');

-- CreateEnum
CREATE TYPE "BillingInterval" AS ENUM ('MONTHLY', 'ANNUAL');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM (
    'CREATED',
    'PENDING',
    'AUTHENTICATION_REQUIRED',
    'ACTIVE',
    'PAYMENT_FAILED',
    'PAST_DUE',
    'PAUSED',
    'CANCELLED',
    'EXPIRED',
    'REFUNDED'
);

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('CREATED', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "PaymentPurpose" AS ENUM ('SUBSCRIPTION_INITIAL', 'SUBSCRIPTION_RENEWAL', 'ONE_TIME');

-- CreateEnum
CREATE TYPE "BillingEventStatus" AS ENUM ('RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED');

-- CreateTable
CREATE TABLE "subscription_plans" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "interval" "BillingInterval",
    "priceMinor" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "isPaid" BOOLEAN NOT NULL DEFAULT false,
    "adFree" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "provider" "BillingProvider",
    "providerPlanId" TEXT,
    "features" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "provider" "BillingProvider" NOT NULL DEFAULT 'RAZORPAY',
    "providerSubscriptionId" TEXT NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'CREATED',
    "startedAt" TIMESTAMP(3),
    "currentPeriodStart" TIMESTAMP(3),
    "currentPeriodEnd" TIMESTAMP(3),
    "nextBillingAt" TIMESTAMP(3),
    "gracePeriodEndsAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
    "refundedAt" TIMESTAMP(3),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "subscriptionId" TEXT,
    "provider" "BillingProvider" NOT NULL DEFAULT 'RAZORPAY',
    "providerPaymentId" TEXT NOT NULL,
    "providerOrderId" TEXT,
    "providerInvoiceId" TEXT,
    "amountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "PaymentStatus" NOT NULL DEFAULT 'CREATED',
    "purpose" "PaymentPurpose" NOT NULL DEFAULT 'SUBSCRIPTION_INITIAL',
    "receiptUrl" TEXT,
    "failureCode" TEXT,
    "failureReason" TEXT,
    "refundedAmountMinor" INTEGER NOT NULL DEFAULT 0,
    "capturedAt" TIMESTAMP(3),
    "refundedAt" TIMESTAMP(3),
    "providerReference" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_events" (
    "id" TEXT NOT NULL,
    "provider" "BillingProvider" NOT NULL DEFAULT 'RAZORPAY',
    "providerEventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "status" "BillingEventStatus" NOT NULL DEFAULT 'RECEIVED',
    "subscriptionId" TEXT,
    "payloadHash" TEXT NOT NULL,
    "errorMessage" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "billing_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "subscription_plans_key_key" ON "subscription_plans"("key");
CREATE UNIQUE INDEX "subscription_plans_providerPlanId_key" ON "subscription_plans"("providerPlanId");
CREATE INDEX "subscription_plans_active_sortOrder_idx" ON "subscription_plans"("active", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_providerSubscriptionId_key" ON "subscriptions"("providerSubscriptionId");
CREATE INDEX "subscriptions_userId_status_idx" ON "subscriptions"("userId", "status");
CREATE INDEX "subscriptions_status_currentPeriodEnd_idx" ON "subscriptions"("status", "currentPeriodEnd");

-- CreateIndex
CREATE UNIQUE INDEX "payments_providerPaymentId_key" ON "payments"("providerPaymentId");
CREATE INDEX "payments_userId_createdAt_idx" ON "payments"("userId", "createdAt");
CREATE INDEX "payments_subscriptionId_idx" ON "payments"("subscriptionId");
CREATE INDEX "payments_status_idx" ON "payments"("status");

-- CreateIndex
CREATE UNIQUE INDEX "billing_events_providerEventId_key" ON "billing_events"("providerEventId");
CREATE INDEX "billing_events_status_receivedAt_idx" ON "billing_events"("status", "receivedAt");
CREATE INDEX "billing_events_eventType_idx" ON "billing_events"("eventType");
CREATE INDEX "billing_events_subscriptionId_idx" ON "billing_events"("subscriptionId");

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_planId_fkey" FOREIGN KEY ("planId") REFERENCES "subscription_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "billing_events" ADD CONSTRAINT "billing_events_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Ensure Supabase Data API roles (when present) cannot touch billing tables directly.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "subscription_plans", "subscriptions", "payments", "billing_events" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "subscription_plans", "subscriptions", "payments", "billing_events" FROM authenticated;
  END IF;
END $$;

-- Seed the canonical plan catalogue rows with NO invented paid prices.
-- Operators set real INR amounts (in paise) and Razorpay plan IDs via /admin/billing.
INSERT INTO "subscription_plans" ("id", "key", "name", "description", "interval", "priceMinor", "currency", "isPaid", "adFree", "active", "provider", "providerPlanId", "features", "sortOrder", "updatedAt")
VALUES
  ('plan_learn_free', 'free', 'Learn Free', 'Full access to Tech Epitome Learn courses, coding practice, visualizer, and AI tutor, supported by restrained ads on approved reading pages.', NULL, NULL, 'INR', false, false, true, NULL, NULL, ARRAY['All courses, lessons, and algorithm patterns', 'Coding practice catalogue and live visualizer', 'Notes, highlights, bookmarks, and spaced revision', 'AI tutor with fair daily usage limits', 'Ads on approved Learn discovery and reading pages only', 'Campus remains permanently ad-free'], 0, CURRENT_TIMESTAMP),
  ('plan_learn_pro_monthly', 'learn_pro_monthly', 'Learn Pro (Monthly)', 'Ad-free Tech Epitome Learn experience billed monthly.', 'MONTHLY', NULL, 'INR', true, true, true, 'RAZORPAY', NULL, ARRAY['Everything in Learn Free', 'Completely ad-free across all of Learn', 'Billing history and self-serve cancellation', 'Cancel at period end — stay ad-free until renewal date', 'Campus remains permanently ad-free'], 10, CURRENT_TIMESTAMP),
  ('plan_learn_pro_annual', 'learn_pro_annual', 'Learn Pro (Annual)', 'Ad-free Tech Epitome Learn experience billed annually.', 'ANNUAL', NULL, 'INR', true, true, true, 'RAZORPAY', NULL, ARRAY['Everything in Learn Free', 'Completely ad-free across all of Learn', 'Annual billing cycle with fewer renewals', 'Billing history and self-serve cancellation', 'Campus remains permanently ad-free'], 20, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
