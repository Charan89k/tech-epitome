-- Forward-only additive migration: enable row-level security (default-deny for
-- non-owner roles) on all monetization tables to satisfy the public-schema RLS
-- invariant tested by src/lib/db/rls.integration.test.ts.
--
-- No policies are granted to `te_tenant`, `anon`, or `authenticated`, so only
-- the application's owner connection can read or write billing data.

ALTER TABLE "subscription_plans" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "subscriptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "billing_events" ENABLE ROW LEVEL SECURITY;
