import { beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique, update, updateMany, create, userFindUnique, sendMail } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  update: vi.fn(),
  updateMany: vi.fn(),
  create: vi.fn(),
  userFindUnique: vi.fn(),
  sendMail: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    emailOtpChallenge: { findUnique, update, updateMany, create },
    user: { findUnique: userFindUnique },
    $transaction: vi.fn(async (fn: (client: unknown) => Promise<unknown>) =>
      fn({
        emailOtpChallenge: { findUnique, update, updateMany, create },
      })
    ),
  },
}));

vi.mock("@/lib/env", () => ({
  clientEnv: {
    NEXT_PUBLIC_APP_URL: "https://techepitome.in",
  },
  getEnv: () => ({
    AUTH_SECRET: "test_auth_secret_0123456789abcdef0123456789",
    AUTH_EMAIL_OTP_REQUIRED: "true",
    AUTH_OTP_TTL_SECONDS: 300,
    AUTH_OTP_RESEND_COOLDOWN_SECONDS: 60,
    AUTH_OTP_MAX_ATTEMPTS: 5,
  }),
}));

vi.mock("@/lib/email", () => ({
  getEmailProvider: () => ({
    isConfigured: () => true,
    send: sendMail,
  }),
}));

import { hashOtpCode } from "@/lib/auth/otp";
import { loginOtpEmail } from "@/lib/email/templates";
import {
  createAndSendEmailOtpChallenge,
  verifyEmailOtpChallenge,
} from "./email-otp";

const SECRET = "test_auth_secret_0123456789abcdef0123456789";

describe("email OTP service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sendMail.mockResolvedValue({ status: "accepted" });
  });

  it("renders branded HTML + plain-text OTP email from info@techepitome.in", () => {
    const msg = loginOtpEmail(
      { email: "learner@example.com", name: "Ada" },
      { code: "654321", expiresMinutes: 5 }
    );
    expect(msg.subject).toBe("Your Tech-Epitome verification code");
    expect(msg.text).toContain("654321");
    expect(msg.text).toContain("info@techepitome.in");
    expect(msg.html).toContain("654321");
  });

  it("invalidates prior open challenges and sends OTP on create", async () => {
    updateMany.mockResolvedValue({ count: 1 });
    create.mockResolvedValue({ id: "ch_new" });
    update.mockResolvedValue({});

    const res = await createAndSendEmailOtpChallenge({
      userId: "u1",
      email: "learner@example.com",
      name: "Ada",
      provider: "credentials",
      redirectTo: "/dashboard",
    });

    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(res.emailDelivered).toBe(true);
    expect(res.maskedEmail).toBe("l***r@example.com");
  });

  it("rejects expired, locked, invalid, and replayed OTP challenges", async () => {
    const now = new Date("2026-12-30T10:00:00.000Z");
    const hash = hashOtpCode("ch_1", "112233", SECRET);

    // Expired
    findUnique.mockResolvedValueOnce({
      id: "ch_1",
      userId: "u1",
      codeHash: hash,
      attempts: 0,
      maxAttempts: 5,
      expiresAt: new Date("2026-12-30T09:59:00.000Z"),
      consumedAt: null,
      invalidatedAt: null,
    });
    expect(await verifyEmailOtpChallenge({ challengeId: "ch_1", code: "112233", now })).toEqual({
      ok: false,
      reason: "expired",
    });

    // Wrong code increments attempts
    findUnique.mockResolvedValueOnce({
      id: "ch_1",
      userId: "u1",
      codeHash: hash,
      attempts: 1,
      maxAttempts: 5,
      expiresAt: new Date("2026-12-30T10:05:00.000Z"),
      consumedAt: null,
      invalidatedAt: null,
    });
    update.mockResolvedValueOnce({ attempts: 2, maxAttempts: 5 });
    expect(await verifyEmailOtpChallenge({ challengeId: "ch_1", code: "999999", now })).toEqual({
      ok: false,
      reason: "invalid_code",
      attemptsRemaining: 3,
    });

    // Race / replay: conditional updateMany returns count 0
    findUnique.mockResolvedValueOnce({
      id: "ch_1",
      userId: "u1",
      codeHash: hash,
      attempts: 0,
      maxAttempts: 5,
      expiresAt: new Date("2026-12-30T10:05:00.000Z"),
      consumedAt: null,
      invalidatedAt: null,
    });
    updateMany.mockResolvedValueOnce({ count: 0 });
    expect(await verifyEmailOtpChallenge({ challengeId: "ch_1", code: "112233", now })).toEqual({
      ok: false,
      reason: "already_used",
    });
  });

  it("consumes valid OTP atomically and returns signed completion proof", async () => {
    const now = new Date("2026-12-30T10:00:00.000Z");
    const hash = hashOtpCode("ch_1", "112233", SECRET);
    findUnique.mockResolvedValueOnce({
      id: "ch_1",
      userId: "u1",
      provider: "credentials",
      redirectTo: "/dashboard",
      codeHash: hash,
      attempts: 0,
      maxAttempts: 5,
      expiresAt: new Date("2026-12-30T10:05:00.000Z"),
      consumedAt: null,
      invalidatedAt: null,
    });
    updateMany.mockResolvedValueOnce({ count: 1 });

    const res = await verifyEmailOtpChallenge({
      challengeId: "ch_1",
      code: "112233",
      now,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.proof).toContain("ch_1.u1.");
    }
  });
});
