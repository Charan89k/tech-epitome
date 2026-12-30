import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { OtpVerifyForm } from "@/components/auth/otp-verify-form";
import { auth } from "@/lib/auth";
import { OTP_COOKIE_NAME } from "@/lib/auth/otp";
import { safeInternalPath } from "@/lib/safe-redirect";
import { getPendingChallengeSummary } from "@/services/email-otp";

export const metadata: Metadata = {
  title: "Verify your identity",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function VerifyOtpPage({
  searchParams,
}: PageProps<"/verify-otp">) {
  const params = await searchParams;
  const next = safeInternalPath(params.next, "/dashboard");
  const cookieStore = await cookies();
  const challengeToken = cookieStore.get(OTP_COOKIE_NAME)?.value;
  const session = await auth();
  const isOAuthPending = Boolean(session?.user?.mfaPending && session.user.mfaChallengeId);

  const summary = await getPendingChallengeSummary(
    isOAuthPending
      ? { challengeId: session!.user.mfaChallengeId! }
      : { challengeToken }
  );

  if (!summary || summary.consumed || summary.invalidated) {
    redirect("/login");
  }

  return (
    <OtpVerifyForm
      maskedEmail={summary.maskedEmail}
      next={next || summary.redirectTo}
      initialCooldownSeconds={summary.cooldownSecondsLeft}
      isOAuthPending={isOAuthPending}
    />
  );
}
