"use server";

import { cookies, headers } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { AuthError } from "next-auth";

import { auth, signIn, signOut, SignInRateLimited } from "@/lib/auth";
import { OTP_COOKIE_NAME } from "@/lib/auth/otp";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { getClientIp, clientIpFromHeaders } from "@/lib/request-context";
import { RATE_LIMITS, rateLimit } from "@/lib/rate-limit";
import { safeInternalPath } from "@/lib/safe-redirect";
import { credentialsSchema, signUpSchema } from "@/lib/validation/auth";
import {
  createAndSendEmailOtpChallenge,
  resendEmailOtpChallenge,
  sendWelcomeEmail,
  userRequiresEmailOtp,
  verifyEmailOtpChallenge,
} from "@/services/email-otp";

/**
 * Auth server actions.
 *
 * Every action re-validates its input server-side; the client schema is a UX
 * convenience and is never trusted. Errors come back as a value rather than a
 * thrown exception so `useActionState` can render them inline.
 */

export type AuthFormState = {
  error?: string;
  /** Field-level messages, keyed by input name. */
  fieldErrors?: Record<string, string>;
};

export async function signInAction(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  // Sign-in is rate limited inside the credentials `authorize` callback,
  // which every route to a password check goes through; see lib/auth.
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const next = safeInternalPath(formData.get("next"), "/dashboard");

  // Two-factor Email OTP pre-check for credentials login: when required
  // (globally or per-account), verify credentials here, send the 6-digit OTP
  // from info@techepitome.in, store ONLY an opaque pending cookie, and NEVER
  // issue an Auth.js session cookie before OTP completion.
  const hdrs = await headers();
  const normalizedEmail = parsed.data.email.toLowerCase();
  const candidateUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: {
      id: true,
      email: true,
      name: true,
      status: true,
      passwordHash: true,
      twoFactorEnabled: true,
    },
  });

  if (candidateUser && userRequiresEmailOtp(candidateUser)) {
    const [byIp, byEmail] = await Promise.all([
      rateLimit(`signin:${clientIpFromHeaders(hdrs)}`, RATE_LIMITS.AUTH_SIGNIN_IP),
      rateLimit(`signin-email:${normalizedEmail}`, RATE_LIMITS.AUTH_SIGNIN),
    ]);
    if (!byIp.success || !byEmail.success) {
      const minutes = Math.max(
        1,
        Math.ceil((Math.max(byIp.resetAt, byEmail.resetAt) - Date.now()) / 60_000)
      );
      return {
        error: `Too many sign-in attempts. Try again in ${minutes} minute${
          minutes === 1 ? "" : "s"
        }.`,
      };
    }

    const ok = await verifyPassword(
      candidateUser.passwordHash ??
        "$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHR2YWx1ZQ$0000000000000000000000000000000000000000000",
      parsed.data.password
    );
    if (!ok || candidateUser.status !== "ACTIVE") {
      return { error: "That email and password combination is not correct." };
    }

    const challenge = await createAndSendEmailOtpChallenge({
      userId: candidateUser.id,
      email: candidateUser.email,
      name: candidateUser.name,
      provider: "credentials",
      redirectTo: next,
      ipAddress: clientIpFromHeaders(hdrs),
      userAgent: hdrs.get("user-agent"),
    });

    const cookieStore = await cookies();
    cookieStore.set(OTP_COOKIE_NAME, challenge.challengeToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: getEnv().AUTH_OTP_TTL_SECONDS,
    });
    redirect(`/verify-otp?next=${encodeURIComponent(next)}`);
  }

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: next,
    });
  } catch (error) {
    // `signIn` signals success by throwing a redirect. `unstable_rethrow`
    // is the supported way to let Next's internal control-flow errors
    // through a catch block instead of reaching into next/dist.
    unstable_rethrow(error);

    if (error instanceof SignInRateLimited) {
      const minutes = Math.max(1, Math.ceil((error.resetAt - Date.now()) / 60_000));
      return {
        error: `Too many sign-in attempts. Try again in ${minutes} minute${
          minutes === 1 ? "" : "s"
        }.`,
      };
    }

    if (error instanceof AuthError) {
      // Deliberately not distinguishing "no such user" from "wrong password".
      return { error: "That email and password combination is not correct." };
    }
    throw error;
  }

  // Unreachable: a successful signIn redirects.
  return {};
}

export async function signUpAction(
  _prev: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const ip = await getClientIp();
  const limited = await rateLimit(`signup:${ip}`, RATE_LIMITS.AUTH_SIGNUP);
  if (!limited.success) {
    return { error: "Too many accounts created from here. Try again later." };
  }

  const parsed = signUpSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const { name, email, password } = parsed.data;
  const normalisedEmail = email.toLowerCase();

  const existing = await prisma.user.findUnique({
    where: { email: normalisedEmail },
    select: { id: true },
  });

  if (existing) {
    // Registration inherently reveals whether an email is taken - there is no
    // way to create an account at that address either way. Say so plainly
    // rather than pretending, and point at recovery.
    return {
      fieldErrors: {
        email: "An account already exists for this email. Sign in instead.",
      },
    };
  }

  const passwordHash = await hashPassword(password);

  const created = await prisma.user.create({
    data: {
      name,
      email: normalisedEmail,
      passwordHash,
      // Created here rather than relying on the adapter's createUser event,
      // which only fires for OAuth sign-ups.
      profile: { create: {} },
    },
    select: { id: true, email: true, name: true },
  });

  // Non-blocking welcome email (idempotent per user).
  void sendWelcomeEmail({
    userId: created.id,
    email: created.email,
    name: created.name,
  });

  // A brand-new account goes to onboarding unless they arrived here on
  // their way somewhere specific — being bounced to a questionnaire after
  // clicking "sign up to save this note" would lose the thing they wanted.
  const next = safeInternalPath(formData.get("next"), "/onboarding");

  try {
    await signIn("credentials", {
      email: normalisedEmail,
      password,
      redirectTo: next,
    });
  } catch (error) {
    unstable_rethrow(error);
    // The account exists; only the automatic sign-in failed.
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }

  return {};
}

export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: "/" });
}

/**
 * OAuth kick-off.
 *
 * `next` goes through `safeInternalPath` here exactly as it does on the
 * credentials path. It is the same attacker-controlled value — it arrives in
 * a hidden field that anyone can rewrite before submitting — and Auth.js
 * hands whatever it is given to `redirectTo` after the callback. Narrowing it
 * to a same-origin path is what keeps the provider round-trip from becoming
 * the open redirect that `safeInternalPath` exists to close.
 *
 * Neither action takes a client-supplied provider id: the provider is a
 * literal in each function, so a rewritten form cannot aim sign-in at a
 * provider that was never configured.
 */
export async function signInWithGoogleAction(formData: FormData): Promise<void> {
  const next = safeInternalPath(formData.get("next"), "/dashboard");
  await signIn("google", { redirectTo: next });
}

export async function signInWithGitHubAction(formData: FormData): Promise<void> {
  const next = safeInternalPath(formData.get("next"), "/dashboard");
  await signIn("github", { redirectTo: next });
}

export type OtpVerifyState = {
  error?: string;
  info?: string;
  /** Set when OAuth session needs a client `update({ mfaCompleted: true })` call. */
  oauthCompleted?: boolean;
  redirectTo?: string;
};

export async function verifyOtpAction(
  _prev: OtpVerifyState,
  formData: FormData
): Promise<OtpVerifyState> {
  const code = String(formData.get("code") ?? "").replace(/\D/g, "");
  if (code.length !== 6) {
    return { error: "Enter all 6 digits of your verification code." };
  }

  const hdrs = await headers();
  const ip = clientIpFromHeaders(hdrs);
  const ipLimit = await rateLimit(`otp-verify:${ip}`, RATE_LIMITS.AUTH_OTP_VERIFY);
  if (!ipLimit.success) {
    return { error: "Too many verification attempts. Please wait a few minutes." };
  }

  const cookieStore = await cookies();
  const challengeToken = cookieStore.get(OTP_COOKIE_NAME)?.value;
  const session = await auth();
  const oauthChallengeId = session?.user?.mfaPending
    ? (session.user.mfaChallengeId ?? undefined)
    : undefined;

  if (!challengeToken && !oauthChallengeId) {
    return { error: "No pending verification challenge. Please sign in again." };
  }

  const result = await verifyEmailOtpChallenge({
    challengeToken: oauthChallengeId ? undefined : challengeToken,
    challengeId: oauthChallengeId,
    code,
  });

  if (!result.ok) {
    switch (result.reason) {
      case "expired":
        return { error: "That code has expired. Request a new code below." };
      case "locked":
        return { error: "Too many wrong attempts. Request a new verification code." };
      case "already_used":
        return { error: "That code was already used. Request a new one or sign in again." };
      case "invalid_code":
        return {
          error: `Incorrect code.${
            typeof result.attemptsRemaining === "number"
              ? ` ${result.attemptsRemaining} attempt${result.attemptsRemaining === 1 ? "" : "s"} left.`
              : ""
          }`,
        };
      default:
        return { error: "Verification session expired. Please sign in again." };
    }
  }

  const target = safeInternalPath(
    formData.get("next") ?? result.redirectTo,
    result.redirectTo || "/dashboard"
  );

  // Send welcome email after OTP completion for newly created accounts (last 24h).
  const verifiedUser = await prisma.user.findUnique({
    where: { id: result.userId },
    select: { id: true, email: true, name: true, createdAt: true },
  });
  if (
    verifiedUser &&
    Date.now() - verifiedUser.createdAt.getTime() < 24 * 60 * 60 * 1000
  ) {
    void sendWelcomeEmail({
      userId: verifiedUser.id,
      email: verifiedUser.email,
      name: verifiedUser.name,
    });
  }

  // OAuth flow: caller runs `session.update({ mfaCompleted: true })`, which
  // `callbacks.jwt` verifies strictly against DB `consumedAt IS NOT NULL`.
  if (oauthChallengeId) {
    return { oauthCompleted: true, redirectTo: target };
  }

  // Credentials flow: clear pending cookie and mint full Auth.js JWT via proof.
  cookieStore.delete(OTP_COOKIE_NAME);
  try {
    await signIn("otp-proof", { proof: result.proof, redirectTo: target });
  } catch (error) {
    unstable_rethrow(error);
    return { error: "Verified, but could not complete sign-in. Please try again." };
  }
  return {};
}

export async function resendOtpAction(): Promise<OtpVerifyState> {
  const hdrs = await headers();
  const ip = clientIpFromHeaders(hdrs);
  const ipLimit = await rateLimit(`otp-send:${ip}`, RATE_LIMITS.AUTH_OTP_SEND);
  if (!ipLimit.success) {
    return { error: "Too many code requests. Please wait before trying again." };
  }

  const cookieStore = await cookies();
  const challengeToken = cookieStore.get(OTP_COOKIE_NAME)?.value;
  const session = await auth();
  const oauthChallengeId = session?.user?.mfaPending
    ? (session.user.mfaChallengeId ?? undefined)
    : undefined;

  const result = await resendEmailOtpChallenge({
    challengeToken: oauthChallengeId ? undefined : challengeToken,
    challengeId: oauthChallengeId,
    ipAddress: ip,
    userAgent: hdrs.get("user-agent"),
  });

  if (!result.ok) {
    if (result.reason === "cooldown") {
      return {
        error: `Please wait ${result.retryAfterSeconds ?? 60}s before requesting another code.`,
      };
    }
    return { error: "Verification session expired. Please sign in again." };
  }

  if (!oauthChallengeId) {
    cookieStore.set(OTP_COOKIE_NAME, result.challengeToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: getEnv().AUTH_OTP_TTL_SECONDS,
    });
  }

  return { info: "A new 6-digit code has been sent to your email." };
}

function fieldErrorsFrom(error: {
  issues: { path: PropertyKey[]; message: string }[];
}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !out[key]) out[key] = issue.message;
  }
  return out;
}
