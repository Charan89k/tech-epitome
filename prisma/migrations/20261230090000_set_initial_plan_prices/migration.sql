-- Forward-only migration: configure initial Learn Pro INR pricing.
-- Monthly: ₹75/month (7500 paise)
-- Annual:  ₹900/year (75 * 12 = 90000 paise)
--
-- Keeps existing operator-configured prices untouched when already non-null.

UPDATE "subscription_plans"
SET "priceMinor" = 7500,
    "currency" = 'INR',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "key" = 'learn_pro_monthly'
  AND "priceMinor" IS NULL;

UPDATE "subscription_plans"
SET "priceMinor" = 90000,
    "currency" = 'INR',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "key" = 'learn_pro_annual'
  AND "priceMinor" IS NULL;
