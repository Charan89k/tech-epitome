import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ExternalLink, ReceiptText, ShieldCheck } from "lucide-react";

import { CancelSubscriptionButton } from "@/components/billing/billing-controls";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import {
  INTERVAL_LABELS,
  SUBSCRIPTION_STATUS_LABELS,
  formatMinorAmount,
} from "@/lib/billing/plans";
import { getUserBillingSummary } from "@/services/billing";

export const metadata: Metadata = {
  title: "Billing",
  robots: { index: false, follow: false },
};

function formatDate(date: Date | null | undefined): string | null {
  if (!date) return null;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export default async function BillingSettingsPage() {
  const user = await requireUser("/settings/billing");
  const summary = await getUserBillingSummary(user.id);
  const { entitlements, currentSubscription, payments } = summary;

  const periodEndLabel = formatDate(
    currentSubscription?.currentPeriodEnd ?? entitlements.currentPeriodEnd
  );
  const canCancel =
    currentSubscription &&
    ["ACTIVE", "PENDING", "PAST_DUE", "PAYMENT_FAILED", "PAUSED"].includes(
      currentSubscription.status
    );

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <Link
        href="/settings"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to settings
      </Link>

      <PageHeader
        title="Plan & billing"
        description="Manage your Learn subscription, renewal status, and payment history. Campus is always ad-free."
        actions={
          <Button asChild size="sm" variant={entitlements.isPaid ? "outline" : "default"}>
            <Link href="/pricing">
              {entitlements.isPaid ? "View plans" : "Compare plans"}
            </Link>
          </Button>
        }
      />

      {summary.billingEnabled && summary.mode === "test" && (
        <div className="mt-4 rounded-lg border border-warning/40 bg-warning/10 px-4 py-2.5 text-xs text-warning-foreground">
          Billing is running in Razorpay <strong>test mode</strong>. Test
          transactions do not charge real funds.
        </div>
      )}

      {/* Current Plan Card */}
      <section className="mt-6 rounded-xl border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold">{entitlements.planName}</h2>
              <Badge variant={entitlements.isAdFree ? "default" : "outline"}>
                {entitlements.isAdFree ? "Ad-free Learn" : "Ad-supported Learn"}
              </Badge>
              {currentSubscription && (
                <Badge variant="outline">
                  {SUBSCRIPTION_STATUS_LABELS[currentSubscription.status]}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {entitlements.isPaid
                ? entitlements.cancelAtPeriodEnd
                  ? `Cancelled — Learn remains ad-free until ${periodEndLabel ?? "the end of your billing period"}.`
                  : entitlements.inGracePeriod
                    ? "Your last renewal failed. Learn stays ad-free during your grace period while Razorpay retries payment."
                    : "Your Learn subscription is active and ads are turned off across all of Learn."
                : "You are on Learn Free. Restrained ads may appear on approved reading and discovery pages only. Campus is always ad-free."}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {canCancel && (
              <CancelSubscriptionButton
                subscriptionId={currentSubscription.id}
                planName={currentSubscription.plan.name}
                periodEndLabel={periodEndLabel}
                billingEnabled={summary.billingEnabled}
              />
            )}
            {!entitlements.isPaid && (
              <Button asChild size="sm">
                <Link href="/pricing">Go ad-free</Link>
              </Button>
            )}
          </div>
        </div>

        {currentSubscription && (
          <dl className="mt-6 grid gap-4 border-t border-border pt-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">Billing interval</dt>
              <dd className="mt-1 font-medium">
                {currentSubscription.plan.interval
                  ? INTERVAL_LABELS[currentSubscription.plan.interval]
                  : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Amount</dt>
              <dd className="mt-1 font-medium tabular-nums">
                {formatMinorAmount(
                  currentSubscription.plan.priceMinor,
                  currentSubscription.plan.currency
                ) ?? "Unconfigured"}{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  {currentSubscription.plan.currency}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Started</dt>
              <dd className="mt-1 font-medium">
                {formatDate(currentSubscription.startedAt) ?? "Pending"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {currentSubscription.cancelAtPeriodEnd
                  ? "Access ends"
                  : "Next billing date"}
              </dt>
              <dd className="mt-1 font-medium">
                {currentSubscription.cancelAtPeriodEnd
                  ? (periodEndLabel ?? "—")
                  : (formatDate(currentSubscription.nextBillingAt) ?? periodEndLabel ?? "—")}
              </dd>
            </div>
          </dl>
        )}

        <p className="mt-5 flex items-center gap-1.5 border-t border-border pt-4 text-xs text-muted-foreground">
          <ShieldCheck className="size-3.5 text-primary" aria-hidden="true" />
          Campus classes, exams, coding assessments, and mock interviews remain
          permanently ad-free on every account.
        </p>
      </section>

      {/* Billing History */}
      <section className="mt-8">
        <div className="mb-3 flex items-center gap-2">
          <ReceiptText className="size-4 text-muted-foreground" aria-hidden="true" />
          <h2 className="text-base font-semibold">Billing history</h2>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {payments.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <p className="text-sm font-medium">No payments yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Your Razorpay payment records and renewal history will appear here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Payment ID</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                        {formatDate(payment.capturedAt ?? payment.createdAt)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {payment.providerPaymentId}
                      </td>
                      <td className="px-4 py-3 font-medium tabular-nums">
                        {formatMinorAmount(payment.amountMinor, payment.currency)}
                        {payment.refundedAmountMinor > 0 && (
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            (Refunded{" "}
                            {formatMinorAmount(
                              payment.refundedAmountMinor,
                              payment.currency
                            )}
                            )
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline">{payment.status}</Badge>
                        {payment.failureReason && (
                          <p className="mt-1 max-w-xs text-xs text-destructive">
                            {payment.failureReason}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {payment.receiptUrl ? (
                          <a
                            href={payment.receiptUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                          >
                            View
                            <ExternalLink className="size-3" aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
