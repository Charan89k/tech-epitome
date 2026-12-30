# Tech Epitome — Authentication Upgrade (Google OAuth + GitHub OAuth + Email OTP 2FA)

## 1. Existing Architecture Audit
Tech Epitome already uses **Auth.js v5 (`next-auth`)** with `PrismaAdapter(prisma)`, JWT sessions (`30d`), `argon2id` passwords, `sessionVersion` per-request revocation (`getCurrentUser()`), `allowDangerousEmailAccountLinking: false`, OAuth token stripping in `events.linkAccount`, and `ResendProvider` (`src/lib/email/`).

## 2. What Was Added
- **Database (`20261230120000_email_otp_2fa`, RLS enabled):**
  - `users.twoFactorEnabled Boolean @default(false)`
  - `email_otp_challenges` (stores SHA-256 cookie token hash + HMAC-SHA256 OTP hash bound to challenge ID — never plaintext OTPs or tokens)
- **Email OTP 2FA (`src/lib/auth/otp.ts`, `src/services/email-otp.ts`):**
  - 6-digit CSPRNG OTP, 5-minute TTL, 60-second resend cooldown, max 5 attempts, prior-challenge invalidation, atomic `updateMany` replay/race protection.
  - Branded HTML + plain-text email template (`loginOtpEmail`) from **`info@techepitome.in`**.
  - **All 3 login methods gated** when `AUTH_EMAIL_OTP_REQUIRED="true"` OR `user.twoFactorEnabled === true`:
    - **Email/Password:** no Auth.js session cookie minted until OTP is verified (`te_otp_pending` `HttpOnly` cookie only → `/verify-otp` → signed one-time `otp-proof`).
    - **Google & GitHub OAuth:** `token.mfaPending = true` blocks `getCurrentUser()` (`null`) and redirects protected routes to `/verify-otp` in `src/proxy.ts` until the DB challenge is consumed.
- **UI:**
  - `/verify-otp` — accessible 6-digit input with auto-advance, paste, backspace, masked email, 60s countdown resend.
  - `/login` & `/signup` — Show/Hide password toggle alongside existing Google & GitHub buttons.
  - `/settings/security` — Email verification status, Email OTP 2FA toggle, password status, connected OAuth providers (safe disconnect only when another login method remains).

## 3. OAuth Provider Configuration

### Google Cloud Console
- Create an **OAuth 2.0 Client ID** (Web application).
- Authorized JavaScript origins:
  - Production: `https://techepitome.in`
  - Local dev: `http://localhost:3000`
- Authorized redirect URIs:
  - Production: `https://techepitome.in/api/auth/callback/google`
  - Local dev: `http://localhost:3000/api/auth/callback/google`
- Env vars: `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`

### GitHub OAuth App
- Settings → Developer settings → OAuth Apps → New OAuth App.
- Homepage URL: `https://techepitome.in`
- Authorization callback URL:
  - Production: `https://techepitome.in/api/auth/callback/github`
  - Local dev: `http://localhost:3000/api/auth/callback/github`
- Env vars: `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`

## 4. Transactional Email (`info@techepitome.in`) & DNS Requirements
We reuse the existing **Resend** provider adapter (`EMAIL_PROVIDER="resend"`, `RESEND_API_KEY`, `EMAIL_FROM="Tech Epitome <info@techepitome.in>"`).

Before setting `AUTH_EMAIL_OTP_REQUIRED="true"`:
1. Add & verify `techepitome.in` in **Resend → Domains**.
2. Copy the **exact** DNS records Resend provides into GoDaddy (`techepitome.in` → DNS) — do **not** invent record values and do **not** overwrite existing records:
   - **SPF** (TXT/MX on send subdomain or apex, as shown by Resend)
   - **DKIM** (TXT records provided by Resend, e.g., `resend._domainkey`)
   - **DMARC** (review the existing `_dmarc` TXT record in GoDaddy before editing; keep `p=quarantine` or align reporting address)
3. Send a test OTP and confirm delivery from `info@techepitome.in` lands in inbox (not spam).
4. Only then set `AUTH_EMAIL_OTP_REQUIRED="true"` in `/etc/tech-epitome/app.env`.

## 5. Rollback
- Set `AUTH_EMAIL_OTP_REQUIRED="false"` and restart `tech-epitome-app-1` to immediately disable global mandatory OTP without touching user accounts or DB tables.
