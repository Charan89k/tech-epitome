# Tech Epitome — Monetization, Billing & Google AdSense

This document covers the architecture, security invariants, external setup,
testing, activation checklist, and rollback procedures for Tech Epitome's
monetization system.

## 1. Product invariants

| Experience / Role | Ads | Notes |
| --- | --- | --- |
| Learn Free (anonymous or signed-in) | Approved Learn pages only | Manual slots, consent-gated |
| Learn Pro (active paid entitlement) | Never | Ad-free across all of Learn |
| Campus Student | Never | Permanently ad-free, regardless of Learn plan |
| Campus Faculty | Never | Permanently ad-free |
| Campus Administrator | Never | Permanently ad-free |
| Platform Super Administrator | Never | Permanently ad-free |
| Auth, portals, `/settings`, `/pricing`, `/share`, `/trace` | Never | Blocked in both app logic and CSP |
| Coding editors, visualizer, SQL lab, exams, interviews, AI tutor | Never | Focused learning environments |

## 2. Subscription architecture

- **Database models** (`prisma/schema.prisma`, migration `20261229090000_monetization_billing`):
  - `SubscriptionPlan` (`subscription_plans`) — centralized catalogue; `priceMinor` (paise for INR) and `providerPlanId` stay `null` until configured by an admin in `/admin/billing`. No commercial prices are invented or hardcoded in code.
  - `Subscription` (`subscriptions`) — links `User` to `SubscriptionPlan` and `providerSubscriptionId` (unique), tracking lifecycle timestamps, grace period, and `cancelAtPeriodEnd`.
  - `Payment` (`payments`) — auditable payment ledger (`providerPaymentId` unique). `userId` uses `onDelete: SetNull` so anonymized financial records survive account deletion.
  - `BillingEvent` (`billing_events`) — idempotency ledger (`providerEventId` unique) with payload SHA-256 hash and processing status.
- **Tenant isolation:** None of these four tables are granted to `te_tenant`. College/Campus database transactions can never read personal Learn billing records.
- **Data export:** `Subscription` and `Payment` are exported in `src/services/account.ts` (stripped of any secret-like fields).

## 3. Entitlements & lifecycle

Single source of truth: `src/lib/billing/entitlements.ts` (pure) and `src/services/entitlements.ts` (DB-backed, request-cached).

| Status | Ad-free entitlement |
| --- | --- |
| `ACTIVE` | Yes while `currentPeriodEnd` is future/null (or inside `gracePeriodEndsAt`) |
| `PENDING` / `PAST_DUE` / `PAYMENT_FAILED` | Yes during remaining paid period or configurable `BILLING_GRACE_PERIOD_DAYS` (default `3`) |
| `CANCELLED` | Yes if `cancelAtPeriodEnd === true` and `currentPeriodEnd > now`; No if immediate or ended |
| `CREATED` / `AUTHENTICATION_REQUIRED` / `PAUSED` / `EXPIRED` / `REFUNDED` | No (reverts to Learn Free rules) |

Never trust client cookies, local storage, query strings, or frontend callbacks for entitlement decisions.

## 4. Razorpay integration & test mode

Implementation: `src/lib/billing/razorpay.ts`, `src/services/billing.ts`, `src/services/billing-webhooks.ts`.

### Environment variables (server-only)
- `BILLING_ENABLED` (`"false"` by default)
- `RAZORPAY_MODE` (`"test"` or `"live"`; `src/lib/env.ts` refuses mismatched key prefixes!)
- `RAZORPAY_KEY_ID` (`rzp_test_...` or `rzp_live_...`)
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET` (minimum 16 chars when billing is enabled)
- `BILLING_GRACE_PERIOD_DAYS` (0–30, default `3`)
- `RAZORPAY_MONTHLY_TOTAL_COUNT` / `RAZORPAY_ANNUAL_TOTAL_COUNT`

### Checkout & verification flow
1. Authenticated user selects Monthly or Annual on `/pricing`.
2. `POST /api/billing/checkout` validates the DB plan (`active && isPaid && priceMinor > 0 && providerPlanId`), blocks duplicate active subscriptions on the same plan, calls `POST https://api.razorpay.com/v1/subscriptions`, and saves a `CREATED` row.
3. Razorpay Checkout opens in the browser.
4. `POST /api/billing/verify` checks:
   - subscription ownership (`subscription.userId === user.id`)
   - official HMAC-SHA256 signature: `HMAC-SHA256(key_secret, "${razorpay_payment_id}|${razorpay_subscription_id}")` with constant-time compare
   - authoritative `GET /v1/subscriptions/:id` and `GET /v1/payments/:id`
   - matching `plan_id`, `amount`, and `currency`
5. `POST /api/billing/webhook/razorpay` independently confirms lifecycle events.

### Webhook configuration
Point Razorpay Dashboard → Webhooks to:
`https://<your-domain>/api/billing/webhook/razorpay`

Subscribe to these official events:
- `subscription.authenticated`
- `subscription.activated`
- `subscription.charged`
- `subscription.pending`
- `subscription.halted`
- `subscription.paused`
- `subscription.resumed`
- `subscription.cancelled`
- `subscription.completed`
- `subscription.updated`
- `payment.authorized`
- `payment.captured`
- `payment.failed`
- `refund.processed`
- `refund.failed`

### Webhook security
- Reads the **raw, unparsed** request body before verifying `X-Razorpay-Signature` with HMAC-SHA256 (`RAZORPAY_WEBHOOK_SECRET`).
- Rejects missing/invalid signatures with `401` before any DB write.
- Enforces payload size cap (512 KB), rate limiting, and `created_at` replay window (24h to accommodate Razorpay retries).
- Deduplicates using `BillingEvent.providerEventId` unique constraint (returns `200 { status: "duplicate" }`).

## 5. Google AdSense & manual ad slots

- **Manual slots only** — Auto Ads must stay **disabled** in your AdSense dashboard.
- **Never loaded in `RootLayout`** — `AdProvider` is mounted only inside `(marketing)` and non-Campus `(shell)` renders.
- **Explicit route allowlist** (`src/lib/ads/config.ts`):
  - `/explore` (`discovery`)
  - `/features` (`content`)
  - `/learn` (`listing`)
  - `/learn/<track>` (`content`)
  - `/learn/<track>/<course>` (`content`)
  - `/patterns` (`listing`)
  - `/patterns/<slug>` (`content`)
  - `/problems` (`listing` only — never `/problems/<slug>`)
- **SPA navigation protection:** If `adsbygoogle.js` was loaded during a Learn session and the user navigates client-side into Campus, `AdProvider` triggers a full document reload (`window.location.replace(pathname)`) so third-party ad code cannot linger in Campus memory.

### Required public env vars
- `NEXT_PUBLIC_ADS_ENABLED="false"` (set `"true"` only after approval & consent setup)
- `NEXT_PUBLIC_ADSENSE_CLIENT_ID="ca-pub-..."`
- `NEXT_PUBLIC_ADSENSE_SLOT_DISCOVERY="..."`
- `NEXT_PUBLIC_ADSENSE_SLOT_CONTENT="..."`
- `NEXT_PUBLIC_ADSENSE_SLOT_LISTING="..."`
- `NEXT_PUBLIC_CMP_ENABLED="false"`
- `NEXT_PUBLIC_CONSENT_MODE_DEFAULT="denied"`

### `ads.txt`
[public/ads.txt](../public/ads.txt) is configured with publisher ID `pub-3759694824552346` (`google.com, pub-3759694824552346, DIRECT, f08c47fec0942fa0`). Verify the exact line matches **AdSense → Sites → ads.txt** before requesting review. Site ownership is also exposed via the zero-script `<meta name="google-adsense-account">` tag on the public homepage (`src/app/(marketing)/page.tsx`) without loading `adsbygoogle.js` globally or touching Campus.

## 6. CSP (`src/proxy.ts`)

- **Ad-eligible Learn routes only:** `frame-src` allows `googleads.g.doubleclick.net`, `tpc.googlesyndication.com`, `*.adtrafficquality.google`, `www.google.com`. Script loading uses the existing per-request nonce + `'strict-dynamic' https:` (per Google's Strict CSP recommendation).
- **Billing routes (`/pricing`, `/settings/billing`):** `frame-src` allows only `api.razorpay.com` and `checkout.razorpay.com`; `connect-src` allows only `'self'`, `api.razorpay.com`, and `lumberjack.razorpay.com`. Zero AdSense permissions.
- **Campus, Admin, Auth, Settings, Workspaces, Labs, `/share`:** `frame-src 'none'`. Zero AdSense or Razorpay permissions.
- **`/trace/*` workers:** Unchanged ultra-strict sandbox CSP.

## 7. Consent & privacy

- Consent cookie: `te_ad_consent` (`v`, `ads`, `personalized`, `updatedAt`), opt-in by default (`NEXT_PUBLIC_CONSENT_MODE_DEFAULT="denied"`).
- Learn-only `ConsentBanner` offers equal choices: **Customize**, **Decline ads**, **Non-personalized**, **Allow all**.
- Google Consent Mode v2 (`ad_storage`, `ad_user_data`, `ad_personalization`) stays `denied` until consent is explicitly saved. Non-personalized requests push `{ params: { npa: "1" } }`.
- Users can reopen preferences anytime via the **Ad privacy preferences** footer link.
- **Important for EEA/UK/CH traffic:** Google requires a Google-certified CMP implementing TCF v2.2 for personalized ads in the EEA/UK/CH. Enable one before activating live ads for those regions.

## 8. Admin operations (`/admin/billing`)

Restricted to platform `ADMIN` role (`requireAdmin` / `requireAdminOrThrow`):
- Subscription counts by status, payment/failure counts, captured & refunded revenue by currency, webhook status/errors.
- Plan editor to configure real INR prices (in paise) and Razorpay Plan IDs — every edit is recorded in `audit_logs`.
- College admins and Campus staff have **zero** access to `/admin/billing` or billing tables.

## 9. Production activation checklist

1. Back up the database before applying migrations.
2. Apply `20261229090000_monetization_billing` using the migrator image (never `migrate reset`).
3. Create Monthly and Annual Plans in Razorpay Dashboard (test mode first).
4. Set `RAZORPAY_MODE="test"`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `BILLING_ENABLED="true"` in host env file (outside git).
5. Configure the Razorpay webhook URL and test checkout → verify → webhook → renewal → cancel → refund in test mode.
6. Set real plan prices and Razorpay Plan IDs in `/admin/billing`.
7. Only after owner approval, switch to `RAZORPAY_MODE="live"` with `rzp_live_*` keys and live Plan IDs.
8. For AdSense: get domain approval in Google AdSense, create manual display units (keep Auto Ads OFF), replace `public/ads.txt`, configure a certified CMP for EEA/UK/CH if targeting those regions, set `NEXT_PUBLIC_ADSENSE_*` env vars, rebuild, and set `NEXT_PUBLIC_ADS_ENABLED="true"`.

## 10. Rollback & recovery

- **Disable ads immediately:** set `NEXT_PUBLIC_ADS_ENABLED="false"` and redeploy/restart (or remove AdSense slot IDs). No migration rollback needed.
- **Disable billing immediately:** set `BILLING_ENABLED="false"` and restart. Existing active subscriptions remain readable in the DB; new checkouts return `503`.
- **App rollback:** previous app builds ignore the 4 new additive tables (`subscription_plans`, `subscriptions`, `payments`, `billing_events`). **Never drop** financial/audit tables during a rollback.
- **DPDP isolation:** All configuration, env vars, DB tables, and deploy steps belong strictly to Tech Epitome. Do not touch DPDP containers, DB, Caddy routes, or env files.
