import "server-only";

import { PrismaAdapter } from "@auth/prisma-adapter";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";

import { authConfig } from "@/lib/auth/config";
import { verifyOtpCompletionProof } from "@/lib/auth/otp";
import { verifyPassword } from "@/lib/auth/password";
import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { RATE_LIMITS, rateLimit } from "@/lib/rate-limit";
import { clientIpFromHeaders } from "@/lib/request-context";
import { credentialsSchema } from "@/lib/validation/auth";
import {
  createAndSendEmailOtpChallenge,
  sendWelcomeEmail,
  userRequiresEmailOtp,
} from "@/services/email-otp";

/**
 * Thrown from `authorize` when the attempt is over the sign-in limit.
 *
 * A `CredentialsSignin` subclass so Auth.js passes it through unwrapped:
 * the sign-in action catches it by type and tells the learner when to
 * retry, instead of reporting a wrong password they did not type.
 */
export class SignInRateLimited extends CredentialsSignin {
  code = "rate_limited";
  constructor(readonly resetAt: number) {
    super();
  }
}

/**
 * Full Auth.js setup. Node runtime only - it pulls in Prisma and the argon2
 * native addon. `proxy.ts` must import `@/lib/auth/config` instead.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,

  // The adapter still persists users and OAuth account links even though
  // sessions themselves are JWTs.
  adapter: PrismaAdapter(prisma),

  providers: [
    ...authConfig.providers,

    Credentials({
      id: "credentials",
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(raw, request) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;

        const { email, password } = parsed.data;

        // The limit lives here, not in the sign-in action, because this is
        // the one place every password check passes through. Auth.js also
        // serves POST /api/auth/callback/credentials, which calls this
        // directly; a limit in the action alone would leave that route open
        // to unlimited guessing. Keyed by address as well as IP so that
        // rotating IPs does not buy more guesses against one account. The
        // per-IP limit is far looser, because a college lab shares one IP.
        const [byIp, byEmail] = await Promise.all([
          rateLimit(
            `signin:${clientIpFromHeaders(request.headers)}`,
            RATE_LIMITS.AUTH_SIGNIN_IP
          ),
          rateLimit(`signin-email:${email.toLowerCase()}`, RATE_LIMITS.AUTH_SIGNIN),
        ]);
        if (!byIp.success || !byEmail.success) {
          throw new SignInRateLimited(Math.max(byIp.resetAt, byEmail.resetAt));
        }

        const user = await prisma.user.findUnique({
          where: { email: email.toLowerCase() },
          select: {
            id: true,
            email: true,
            name: true,
            image: true,
            role: true,
            status: true,
            sessionVersion: true,
            passwordHash: true,
          },
        });

        // Hash a throwaway value when the account does not exist so that a
        // missing user and a wrong password take the same amount of time.
        // Without this, response timing enumerates registered emails.
        const ok = await verifyPassword(
          user?.passwordHash ??
            "$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHR2YWx1ZQ$0000000000000000000000000000000000000000000",
          password
        );

        // A suspended account fails exactly like a wrong password, after the
        // same hashing work, so the response does not reveal the suspension.
        if (!user || !ok || user.status !== "ACTIVE") return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
          role: user.role,
          sessionVersion: user.sessionVersion,
        };
      },
    }),

    // Internal one-time proof provider: mints the final JWT strictly AFTER a
    // credentials Email OTP challenge has been atomically consumed in Postgres.
    Credentials({
      id: "otp-proof",
      name: "Verified Email OTP",
      credentials: {
        proof: { label: "Proof", type: "text" },
      },
      async authorize(raw) {
        const proof = typeof raw?.proof === "string" ? raw.proof : "";
        if (!proof) return null;
        const verified = verifyOtpCompletionProof(proof, getEnv().AUTH_SECRET);
        if (!verified) return null;

        const challenge = await prisma.emailOtpChallenge.findUnique({
          where: { id: verified.challengeId },
          select: { userId: true, consumedAt: true, invalidatedAt: true },
        });
        if (
          !challenge ||
          challenge.userId !== verified.userId ||
          !challenge.consumedAt ||
          challenge.invalidatedAt
        ) {
          return null;
        }

        const user = await prisma.user.findUnique({
          where: { id: verified.userId },
          select: {
            id: true,
            email: true,
            name: true,
            image: true,
            role: true,
            status: true,
            sessionVersion: true,
          },
        });
        if (!user || user.status !== "ACTIVE") return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
          role: user.role,
          sessionVersion: user.sessionVersion,
        };
      },
    }),
  ],

  callbacks: {
    ...authConfig.callbacks,
    /**
     * OAuth sign-in for an existing account: `user` is the adapter's row,
     * so a suspended account is refused here without another query. New
     * accounts have no status yet and are created ACTIVE.
     */
    signIn(params) {
      if (params.user?.status === "SUSPENDED") return false;
      return authConfig.callbacks.signIn(params);
    },

    /**
     * Enforces mandatory Email OTP 2FA for Google & GitHub OAuth sign-ins
     * when AUTH_EMAIL_OTP_REQUIRED="true" or user.twoFactorEnabled === true.
     * Clears `mfaPending` ONLY after DB confirms `consumedAt IS NOT NULL`.
     */
    async jwt(params) {
      const token = authConfig.callbacks.jwt(params);
      const { user, account, trigger, session } = params;

      if (
        user?.id &&
        account &&
        (account.provider === "google" || account.provider === "github")
      ) {
        const dbUser = await prisma.user.findUnique({
          where: { id: user.id },
          select: { id: true, email: true, name: true, twoFactorEnabled: true },
        });
        if (dbUser && userRequiresEmailOtp(dbUser)) {
          const challenge = await createAndSendEmailOtpChallenge({
            userId: dbUser.id,
            email: dbUser.email,
            name: dbUser.name,
            provider: account.provider,
            redirectTo: "/dashboard",
          });
          token.mfaPending = true;
          token.mfaChallengeId = challenge.challengeId;
        } else {
          token.mfaPending = false;
          token.mfaChallengeId = null;
        }
      }

      if (
        trigger === "update" &&
        token.mfaPending &&
        typeof token.mfaChallengeId === "string" &&
        typeof (session as { mfaCompleted?: unknown } | undefined)?.mfaCompleted ===
          "boolean"
      ) {
        const consumed = await prisma.emailOtpChallenge.findUnique({
          where: { id: token.mfaChallengeId },
          select: { userId: true, consumedAt: true, invalidatedAt: true },
        });
        if (
          consumed &&
          consumed.userId === token.id &&
          consumed.consumedAt &&
          !consumed.invalidatedAt
        ) {
          token.mfaPending = false;
          token.mfaChallengeId = null;
        }
      }

      return token;
    },
  },

  events: {
    /**
     * Every user needs a Profile row; it holds the denormalised counters the
     * dashboard reads. Creating it here means no other code path has to
     * handle a null profile.
     */
    async createUser({ user }) {
      if (!user.id) return;
      await prisma.profile.upsert({
        where: { userId: user.id },
        create: { userId: user.id },
        update: {},
      });
      // When Email OTP is NOT gating this login, send the welcome email right
      // after first account creation. When Email OTP IS required, the OTP
      // completion handler sends it after login finishes.
      if (user.email && !userRequiresEmailOtp({})) {
        void sendWelcomeEmail({
          userId: user.id,
          email: user.email,
          name: user.name,
        });
      }
    },

    /**
     * Drops the provider tokens the adapter just wrote.
     *
     * The adapter persists whatever the provider returned — access token,
     * refresh token, id token — because that is what an app calling the
     * provider's API on the user's behalf would need. Tech Epitome uses
     * Google and GitHub for identity only: it never reads a repository,
     * never touches a calendar, never calls either API after the callback
     * completes. Sessions are JWTs, so nothing downstream reads these
     * columns either.
     *
     * Keeping them would mean holding live third-party credentials for
     * every learner in exchange for no capability at all, which only ever
     * reads as a liability in a breach. The row itself stays: the
     * `(provider, providerAccountId)` pair is what identifies a returning
     * OAuth user, and that is the part we actually need.
     *
     * The columns stay in the schema because they are part of the adapter's
     * contract — this empties them rather than migrating them away.
     */
    async linkAccount({ account }) {
      await prisma.account.updateMany({
        where: {
          provider: account.provider,
          providerAccountId: account.providerAccountId,
        },
        data: {
          access_token: null,
          refresh_token: null,
          id_token: null,
          expires_at: null,
          session_state: null,
          scope: null,
        },
      });
    },
  },
});
