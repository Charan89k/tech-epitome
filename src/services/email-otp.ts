import "server-only";

import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { getEmailProvider } from "@/lib/email";
import { loginOtpEmail, welcomeEmail } from "@/lib/email/templates";
import {
  generateChallengeToken,
  generateOtpCode,
  hashChallengeToken,
  hashOtpCode,
  maskEmail,
  signOtpCompletionProof,
  verifyOtpHash,
} from "@/lib/auth/otp";

export const OTP_PURPOSE_SIGNIN = "SIGNIN_2FA";

export function isGlobalEmailOtpRequired(): boolean {
  return getEnv().AUTH_EMAIL_OTP_REQUIRED === "true";
}

export function userRequiresEmailOtp(user: { twoFactorEnabled?: boolean }): boolean {
  return isGlobalEmailOtpRequired() || Boolean(user.twoFactorEnabled);
}

function otpPolicy() {
  const env = getEnv();
  return {
    ttlSeconds: env.AUTH_OTP_TTL_SECONDS,
    cooldownSeconds: env.AUTH_OTP_RESEND_COOLDOWN_SECONDS,
    maxAttempts: env.AUTH_OTP_MAX_ATTEMPTS,
    secret: env.AUTH_SECRET,
  };
}

export async function createAndSendEmailOtpChallenge(params: {
  userId: string;
  email: string;
  name?: string | null;
  provider: "credentials" | "google" | "github";
  redirectTo: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<{
  challengeId: string;
  challengeToken: string;
  maskedEmail: string;
  expiresAt: Date;
  resendAfter: Date;
  emailDelivered: boolean;
}> {
  const policy = otpPolicy();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + policy.ttlSeconds * 1000);
  const resendAfter = new Date(now.getTime() + policy.cooldownSeconds * 1000);
  const challengeToken = generateChallengeToken();
  const challengeTokenHash = hashChallengeToken(challengeToken);
  const code = generateOtpCode();

  // Invalidate any previous open challenges for this user atomically.
  const challenge = await prisma.$transaction(async (tx) => {
    await tx.emailOtpChallenge.updateMany({
      where: {
        userId: params.userId,
        purpose: OTP_PURPOSE_SIGNIN,
        consumedAt: null,
        invalidatedAt: null,
      },
      data: { invalidatedAt: now },
    });

    const created = await tx.emailOtpChallenge.create({
      data: {
        userId: params.userId,
        challengeTokenHash,
        // Placeholder overwritten below with challenge ID binding.
        codeHash: "pending",
        provider: params.provider,
        purpose: OTP_PURPOSE_SIGNIN,
        redirectTo: params.redirectTo,
        maxAttempts: policy.maxAttempts,
        expiresAt,
        resendAfter,
        ipAddress: params.ipAddress ?? null,
        userAgent: params.userAgent ? params.userAgent.slice(0, 240) : null,
      },
      select: { id: true },
    });

    const codeHash = hashOtpCode(created.id, code, policy.secret);
    await tx.emailOtpChallenge.update({
      where: { id: created.id },
      data: { codeHash },
    });

    return created;
  });

  const message = {
    ...loginOtpEmail(
      { email: params.email, name: params.name },
      { code, expiresMinutes: Math.max(1, Math.round(policy.ttlSeconds / 60)) }
    ),
    idempotencyKey: `otp:${challenge.id}`,
  };

  let emailDelivered = false;
  try {
    const provider = getEmailProvider();
    const res = await provider.send(message);
    emailDelivered = res.status === "accepted";
  } catch (err) {
    console.error(
      "[email-otp] send failed",
      err instanceof Error ? err.message : "unknown"
    );
  }

  return {
    challengeId: challenge.id,
    challengeToken,
    maskedEmail: maskEmail(params.email),
    expiresAt,
    resendAfter,
    emailDelivered,
  };
}

export async function getPendingChallengeSummary(challengeTokenOrId: {
  challengeToken?: string;
  challengeId?: string;
}) {
  const where = challengeTokenOrId.challengeToken
    ? { challengeTokenHash: hashChallengeToken(challengeTokenOrId.challengeToken) }
    : challengeTokenOrId.challengeId
      ? { id: challengeTokenOrId.challengeId }
      : null;
  if (!where) return null;

  const challenge = await prisma.emailOtpChallenge.findUnique({
    where,
    select: {
      id: true,
      userId: true,
      provider: true,
      redirectTo: true,
      attempts: true,
      maxAttempts: true,
      expiresAt: true,
      resendAfter: true,
      consumedAt: true,
      invalidatedAt: true,
    },
  });
  if (!challenge) return null;

  const user = await prisma.user.findUnique({
    where: { id: challenge.userId },
    select: { email: true, name: true, status: true },
  });
  if (!user || user.status !== "ACTIVE") return null;

  const now = Date.now();
  return {
    id: challenge.id,
    userId: challenge.userId,
    provider: challenge.provider,
    redirectTo: challenge.redirectTo,
    maskedEmail: maskEmail(user.email),
    attemptsRemaining: Math.max(0, challenge.maxAttempts - challenge.attempts),
    expired: challenge.expiresAt.getTime() <= now,
    consumed: Boolean(challenge.consumedAt),
    invalidated: Boolean(challenge.invalidatedAt),
    expiresAt: challenge.expiresAt,
    resendAfter: challenge.resendAfter,
    cooldownSecondsLeft: Math.max(0, Math.ceil((challenge.resendAfter.getTime() - now) / 1000)),
  };
}

export type VerifyOtpResult =
  | {
      ok: true;
      challengeId: string;
      userId: string;
      provider: string;
      redirectTo: string;
      proof: string;
    }
  | {
      ok: false;
      reason: "not_found" | "expired" | "locked" | "invalid_code" | "already_used";
      attemptsRemaining?: number;
    };

/**
 * Verifies a 6-digit OTP code atomically. Prevents replay and concurrent
 * verification races via conditional `updateMany` on `consumedAt IS NULL`.
 */
export async function verifyEmailOtpChallenge(params: {
  challengeToken?: string;
  challengeId?: string;
  code: string;
  now?: Date;
}): Promise<VerifyOtpResult> {
  const policy = otpPolicy();
  const now = params.now ?? new Date();
  const cleanCode = params.code.trim();

  const where = params.challengeToken
    ? { challengeTokenHash: hashChallengeToken(params.challengeToken) }
    : params.challengeId
      ? { id: params.challengeId }
      : null;
  if (!where) return { ok: false, reason: "not_found" };

  const challenge = await prisma.emailOtpChallenge.findUnique({ where });
  if (!challenge) return { ok: false, reason: "not_found" };
  if (challenge.consumedAt || challenge.invalidatedAt) {
    return { ok: false, reason: "already_used" };
  }
  if (challenge.expiresAt.getTime() <= now.getTime()) {
    return { ok: false, reason: "expired" };
  }
  if (challenge.attempts >= challenge.maxAttempts) {
    return { ok: false, reason: "locked", attemptsRemaining: 0 };
  }

  const valid = verifyOtpHash(challenge.id, cleanCode, challenge.codeHash, policy.secret);
  if (!valid) {
    const updated = await prisma.emailOtpChallenge.update({
      where: { id: challenge.id },
      data: { attempts: { increment: 1 } },
      select: { attempts: true, maxAttempts: true },
    });
    const remaining = Math.max(0, updated.maxAttempts - updated.attempts);
    return {
      ok: false,
      reason: remaining === 0 ? "locked" : "invalid_code",
      attemptsRemaining: remaining,
    };
  }

  // Atomic one-time consumption gate (guards against concurrent races).
  const consumed = await prisma.emailOtpChallenge.updateMany({
    where: {
      id: challenge.id,
      consumedAt: null,
      invalidatedAt: null,
      expiresAt: { gt: now },
      attempts: { lt: challenge.maxAttempts },
    },
    data: { consumedAt: now },
  });

  if (consumed.count !== 1) {
    return { ok: false, reason: "already_used" };
  }

  const proof = signOtpCompletionProof({
    challengeId: challenge.id,
    userId: challenge.userId,
    expUnix: Math.floor(now.getTime() / 1000) + 120,
    secret: policy.secret,
  });

  return {
    ok: true,
    challengeId: challenge.id,
    userId: challenge.userId,
    provider: challenge.provider,
    redirectTo: challenge.redirectTo,
    proof,
  };
}

export async function resendEmailOtpChallenge(params: {
  challengeToken?: string;
  challengeId?: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<
  | {
      ok: true;
      challengeId: string;
      challengeToken: string;
      resendAfter: Date;
      expiresAt: Date;
    }
  | { ok: false; reason: "not_found" | "cooldown"; retryAfterSeconds?: number }
> {
  const where = params.challengeToken
    ? { challengeTokenHash: hashChallengeToken(params.challengeToken) }
    : params.challengeId
      ? { id: params.challengeId }
      : null;
  if (!where) return { ok: false, reason: "not_found" };

  const existing = await prisma.emailOtpChallenge.findUnique({ where });
  if (!existing || existing.consumedAt || existing.invalidatedAt) {
    return { ok: false, reason: "not_found" };
  }

  const nowMs = Date.now();
  if (existing.resendAfter.getTime() > nowMs) {
    return {
      ok: false,
      reason: "cooldown",
      retryAfterSeconds: Math.ceil((existing.resendAfter.getTime() - nowMs) / 1000),
    };
  }

  const user = await prisma.user.findUnique({
    where: { id: existing.userId },
    select: { id: true, email: true, name: true, status: true },
  });
  if (!user || user.status !== "ACTIVE") {
    return { ok: false, reason: "not_found" };
  }

  const fresh = await createAndSendEmailOtpChallenge({
    userId: user.id,
    email: user.email,
    name: user.name,
    provider:
      existing.provider === "google" || existing.provider === "github"
        ? existing.provider
        : "credentials",
    redirectTo: existing.redirectTo,
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
  });

  return {
    ok: true,
    challengeId: fresh.challengeId,
    challengeToken: fresh.challengeToken,
    resendAfter: fresh.resendAfter,
    expiresAt: fresh.expiresAt,
  };
}

/**
 * Non-blocking welcome email sent once per user account (`idempotencyKey`
 * prevents duplicate sends on retries). Never throws so sign-up and login
 * are never blocked by email provider latency or downtime.
 */
export async function sendWelcomeEmail(params: {
  userId: string;
  email: string;
  name?: string | null;
}): Promise<boolean> {
  try {
    const provider = getEmailProvider();
    const message = {
      ...welcomeEmail({ email: params.email, name: params.name }),
      idempotencyKey: `welcome:${params.userId}`,
    };
    const res = await provider.send(message);
    return res.status === "accepted";
  } catch (err) {
    console.error(
      "[welcome-email] send failed",
      err instanceof Error ? err.message : "unknown"
    );
    return false;
  }
}
