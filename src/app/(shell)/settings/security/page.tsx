import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, KeyRound, Mail, ShieldCheck } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { emailIsConfigured } from "@/lib/email";
import { isGitHubAuthEnabled, isGoogleAuthEnabled } from "@/lib/env";
import { isGlobalEmailOtpRequired } from "@/services/email-otp";

import { disconnectProviderAction, toggleTwoFactorAction } from "./actions";

export const metadata: Metadata = {
  title: "Security & Sign-in",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function SecuritySettingsPage() {
  const user = await requireUser("/settings/security");
  const account = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: {
      email: true,
      emailVerified: true,
      passwordHash: true,
      twoFactorEnabled: true,
      accounts: { select: { provider: true } },
    },
  });

  const providers = new Set(account.accounts.map((a) => a.provider));
  const totalMethods = (account.passwordHash ? 1 : 0) + account.accounts.length;
  const otpMandatory = isGlobalEmailOtpRequired();
  const otpActive = otpMandatory || account.twoFactorEnabled;
  const mailReady = emailIsConfigured();

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <Link
        href="/settings"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to settings
      </Link>

      <PageHeader
        title="Security & sign-in"
        description="Manage Email OTP two-factor authentication, password status, and connected OAuth providers."
      />

      <div className="mt-6 space-y-5">
        {/* Email & Verification */}
        <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 size-5 text-muted-foreground" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold">Email address</h2>
                <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                  {account.email}
                </p>
              </div>
            </div>
            <Badge variant={account.emailVerified ? "default" : "outline"}>
              {account.emailVerified ? "Verified" : "Unverified"}
            </Badge>
          </div>
        </section>

        {/* Email OTP 2FA */}
        <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 size-5 text-primary" aria-hidden="true" />
              <div className="max-w-xl">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold">
                    Email OTP two-factor authentication
                  </h2>
                  <Badge variant={otpActive ? "default" : "outline"}>
                    {otpMandatory ? "Required site-wide" : otpActive ? "On" : "Off"}
                  </Badge>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Sends a single-use 6-digit code from{" "}
                  <span className="font-mono text-foreground">info@techepitome.in</span>{" "}
                  on every sign-in (Email/Password, Google, and GitHub). Codes expire
                  after 5 minutes.
                </p>
                {!mailReady && (
                  <p className="mt-1.5 text-xs text-warning">
                    Transactional email is not configured on this deployment yet. Enable
                    email before turning on 2FA to avoid locking yourself out.
                  </p>
                )}
              </div>
            </div>

            {!otpMandatory && (
              <form action={toggleTwoFactorAction.bind(null, !account.twoFactorEnabled)}>
                <Button
                  type="submit"
                  size="sm"
                  variant={account.twoFactorEnabled ? "outline" : "default"}
                  disabled={!account.twoFactorEnabled && !mailReady}
                >
                  {account.twoFactorEnabled ? "Turn off 2FA" : "Enable Email OTP"}
                </Button>
              </form>
            )}
          </div>
        </section>

        {/* Password Status */}
        <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <KeyRound className="mt-0.5 size-5 text-muted-foreground" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold">Password</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {account.passwordHash
                    ? "Password sign-in is active (argon2id hashed)."
                    : "No password set — you sign in via a linked OAuth provider."}
                </p>
              </div>
            </div>
            <Button asChild size="sm" variant="outline">
              <Link href="/forgot-password">
                {account.passwordHash ? "Reset password" : "Set a password"}
              </Link>
            </Button>
          </div>
        </section>

        {/* Connected OAuth Providers */}
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-sm font-semibold">Connected providers</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            OAuth provider tokens are discarded immediately after identity verification.
            Accounts are never auto-merged by email address alone.
          </p>

          <ul className="mt-4 divide-y divide-border text-sm">
            {(
              [
                { id: "google", label: "Google", enabled: isGoogleAuthEnabled() },
                { id: "github", label: "GitHub", enabled: isGitHubAuthEnabled() },
              ] as const
            ).map((item) => {
              const connected = providers.has(item.id);
              const canDisconnect = connected && totalMethods > 1;
              return (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{item.label}</span>
                    {connected ? (
                      <Badge variant="outline" className="gap-1 text-xs">
                        <CheckCircle2 className="size-3 text-success" aria-hidden="true" />
                        Connected
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-xs text-muted-foreground">
                        {item.enabled ? "Not connected" : "Not configured"}
                      </Badge>
                    )}
                  </div>

                  {connected && (
                    <form action={disconnectProviderAction.bind(null, item.id)}>
                      <Button
                        type="submit"
                        size="sm"
                        variant="outline"
                        disabled={!canDisconnect}
                        title={
                          canDisconnect
                            ? `Disconnect ${item.label}`
                            : "Add another sign-in method before disconnecting your last one."
                        }
                      >
                        Disconnect
                      </Button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
