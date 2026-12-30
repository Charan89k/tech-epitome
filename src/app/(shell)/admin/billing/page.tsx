import type { Metadata } from "next";

import { BillingPlanEditor } from "@/components/admin/billing-plan-editor";
import { StatPanel } from "@/components/admin/stat-panel";
import { Badge } from "@/components/ui/badge";
import {
  SUBSCRIPTION_STATUS_LABELS,
  formatMinorAmount,
} from "@/lib/billing/plans";
import { getAdminBillingOverview } from "@/services/billing";

export const metadata: Metadata = { title: "Billing" };

export const dynamic = "force-dynamic";

function shortDate(date: Date | null | undefined): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default async function AdminBillingPage() {
  const overview = await getAdminBillingOverview();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge variant={overview.billingEnabled ? "default" : "outline"}>
          {overview.billingEnabled ? "Billing enabled" : "Billing disabled"}
        </Badge>
        <Badge variant="outline">Mode: {overview.mode}</Badge>
        <Badge variant="outline">
          Grace period: {overview.gracePeriodDays}d
        </Badge>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <StatPanel
          id="subscriptions"
          title="Subscriptions"
          stats={[
            { label: "Active", value: overview.statusCounts.ACTIVE ?? 0 },
            { label: "Cancelled", value: overview.statusCounts.CANCELLED ?? 0 },
            { label: "Expired", value: overview.statusCounts.EXPIRED ?? 0 },
            {
              label: "Pending / Past due",
              value:
                (overview.statusCounts.PENDING ?? 0) +
                (overview.statusCounts.PAST_DUE ?? 0) +
                (overview.statusCounts.PAYMENT_FAILED ?? 0),
            },
          ]}
        />
        <StatPanel
          id="payments"
          title="Payments & webhooks"
          stats={[
            { label: "Total payments", value: overview.payments.total },
            { label: "Failed payments", value: overview.payments.failed },
            { label: "Webhooks", value: overview.webhooks.total },
            { label: "Failed webhooks", value: overview.webhooks.failed },
          ]}
        />
      </div>

      {overview.payments.revenueByCurrency.length > 0 && (
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-base font-semibold">Captured revenue</h2>
          <dl className="mt-3 grid gap-4 sm:grid-cols-3">
            {overview.payments.revenueByCurrency.map((row) => (
              <div key={row.currency} className="rounded-lg border border-border p-3">
                <dt className="text-xs text-muted-foreground">{row.currency}</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">
                  {formatMinorAmount(row.grossMinor, row.currency)}
                </dd>
                {row.refundedMinor > 0 && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Refunded: {formatMinorAmount(row.refundedMinor, row.currency)}
                  </p>
                )}
              </div>
            ))}
          </dl>
        </section>
      )}

      {/* Plan Configuration */}
      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-base font-semibold">Plan configuration</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Set real prices in minor units (paise for INR) and matching Razorpay Plan
          IDs. Every edit is written to the platform audit log.
        </p>
        <div className="mt-4 space-y-4">
          {overview.plans.map((plan) => (
            <BillingPlanEditor key={plan.id} plan={plan} />
          ))}
        </div>
      </section>

      {/* Recent Subscriptions */}
      <section className="rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-base font-semibold">Recent subscriptions</h2>
        </div>
        {overview.recentSubscriptions.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            No subscriptions yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">User</th>
                  <th className="px-4 py-2.5 font-medium">Plan</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Period end</th>
                  <th className="px-4 py-2.5 font-medium">Provider ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {overview.recentSubscriptions.map((sub) => (
                  <tr key={sub.id}>
                    <td className="px-4 py-2.5 text-xs">{sub.user.email}</td>
                    <td className="px-4 py-2.5 text-xs">{sub.plan.name}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant="outline">
                        {SUBSCRIPTION_STATUS_LABELS[sub.status]}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      {shortDate(sub.currentPeriodEnd)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs">
                      {sub.providerSubscriptionId}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent Payments */}
      <section className="rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-base font-semibold">Recent payments</h2>
        </div>
        {overview.recentPayments.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            No payment records yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">User</th>
                  <th className="px-4 py-2.5 font-medium">Amount</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Payment ID</th>
                  <th className="px-4 py-2.5 font-medium">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {overview.recentPayments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="px-4 py-2.5 text-xs">
                      {payment.user?.email ?? "Deleted / unlinked"}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-medium tabular-nums">
                      {formatMinorAmount(payment.amountMinor, payment.currency)}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant="outline">{payment.status}</Badge>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs">
                      {payment.providerPaymentId}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      {shortDate(payment.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent Webhook Events */}
      <section className="rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-base font-semibold">Webhook events</h2>
        </div>
        {overview.recentEvents.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            No webhook events received yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Event</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Event ID</th>
                  <th className="px-4 py-2.5 font-medium">Received</th>
                  <th className="px-4 py-2.5 font-medium">Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {overview.recentEvents.map((event) => (
                  <tr key={event.id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{event.eventType}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant="outline">{event.status}</Badge>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs">
                      {event.providerEventId}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      {shortDate(event.receivedAt)}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-destructive">
                      {event.errorMessage ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
