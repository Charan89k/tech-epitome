-- Forward-only additive migration: Email OTP Two-Factor Authentication.
-- Preserves all existing users, passwords, sessions, memberships, and billing rows.

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "twoFactorEnabled" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "email_otp_challenges" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "challengeTokenHash" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'credentials',
    "purpose" TEXT NOT NULL DEFAULT 'SIGNIN_2FA',
    "redirectTo" TEXT NOT NULL DEFAULT '/dashboard',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "resendAfter" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "invalidatedAt" TIMESTAMP(3),
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_otp_challenges_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "email_otp_challenges_challengeTokenHash_key"
  ON "email_otp_challenges"("challengeTokenHash");
CREATE INDEX IF NOT EXISTS "email_otp_challenges_userId_purpose_consumedAt_idx"
  ON "email_otp_challenges"("userId", "purpose", "consumedAt");
CREATE INDEX IF NOT EXISTS "email_otp_challenges_expiresAt_idx"
  ON "email_otp_challenges"("expiresAt");

ALTER TABLE "email_otp_challenges"
  ADD CONSTRAINT "email_otp_challenges_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row-Level Security (default-deny for non-owner roles)
ALTER TABLE "email_otp_challenges" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "email_otp_challenges" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "email_otp_challenges" FROM authenticated;
  END IF;
END $$;
