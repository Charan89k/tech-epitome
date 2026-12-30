import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: "USER" | "ADMIN";
      /** User.sessionVersion when the token was minted. */
      sessionVersion: number;
      /** True while an OAuth sign-in is waiting for Email OTP verification. */
      mfaPending?: boolean;
      mfaChallengeId?: string | null;
    } & DefaultSession["user"];
  }

  interface User {
    role?: "USER" | "ADMIN";
    status?: "ACTIVE" | "SUSPENDED";
    sessionVersion?: number;
    twoFactorEnabled?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: "USER" | "ADMIN";
    /** Absent on tokens minted before sessionVersion existed; reads as 0. */
    sv?: number;
    mfaPending?: boolean;
    mfaChallengeId?: string | null;
  }
}

export {};
