import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";

/**
 * Pure cryptographic helpers for Email OTP Two-Factor Authentication.
 *
 * Security invariants:
 *   - 6-digit OTPs generated with CSPRNG (`crypto.randomInt(0, 1_000_000)`).
 *   - Never stored in plaintext: HMAC-SHA256 keyed with server secret.
 *   - Challenge cookies hold a 256-bit random opaque token; only its SHA-256
 *     digest is persisted in PostgreSQL.
 *   - Constant-time comparison on all secret/code checks.
 */

export const OTP_COOKIE_NAME = "te_otp_pending";
export const OTP_DIGITS = 6;

export function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(OTP_DIGITS, "0");
}

export function generateChallengeToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashChallengeToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function hashOtpCode(
  challengeId: string,
  code: string,
  secret: string
): string {
  return createHmac("sha256", secret)
    .update(`otp:${challengeId}:${code.trim()}`)
    .digest("hex");
}

export function verifyOtpHash(
  challengeId: string,
  code: string,
  storedHash: string,
  secret: string
): boolean {
  if (!/^\d{6}$/.test(code.trim()) || !storedHash || !secret) return false;
  const candidate = hashOtpCode(challengeId, code, secret);
  const a = createHash("sha256").update(candidate).digest();
  const b = createHash("sha256").update(storedHash).digest();
  return timingSafeEqual(a, b);
}

/**
 * Short-lived server-signed proof minted ONLY after a credentials OTP
 * challenge is atomically marked `consumedAt` in PostgreSQL. Lets Auth.js
 * issue the final JWT without ever storing or re-checking the user's password.
 */
export function signOtpCompletionProof(params: {
  challengeId: string;
  userId: string;
  expUnix: number;
  secret: string;
}): string {
  const payload = `${params.challengeId}.${params.userId}.${params.expUnix}`;
  const sig = createHmac("sha256", params.secret)
    .update(`otp-proof:${payload}`)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyOtpCompletionProof(
  proof: string,
  secret: string,
  nowUnix: number = Math.floor(Date.now() / 1000)
): { challengeId: string; userId: string } | null {
  const parts = proof.split(".");
  if (parts.length !== 4) return null;
  const [challengeId, userId, expStr, sig] = parts as [string, string, string, string];
  const expUnix = Number.parseInt(expStr, 10);
  if (!challengeId || !userId || !Number.isFinite(expUnix) || expUnix < nowUnix) {
    return null;
  }
  const expected = createHmac("sha256", secret)
    .update(`otp-proof:${challengeId}.${userId}.${expStr}`)
    .digest("base64url");
  const a = createHash("sha256").update(sig).digest();
  const b = createHash("sha256").update(expected).digest();
  if (!timingSafeEqual(a, b)) return null;
  return { challengeId, userId };
}

/** Masks an email for UI display (e.g. "c***k@gmail.com"). */
export function maskEmail(email: string): string {
  const at = email.indexOf("@");
  if (at <= 0) return "***";
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (local.length <= 2) return `${local[0] ?? "*"}***@${domain}`;
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}
