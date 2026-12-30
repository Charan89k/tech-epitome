"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatMinorAmount } from "@/lib/billing/plans";
import type { PublicPlan } from "@/services/billing";
import { cn } from "@/lib/utils";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: (resp: unknown) => void) => void;
    };
  }
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") return resolve(false);
    if (window.Razorpay) return resolve(true);
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(true), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

type Props = {
  plans: PublicPlan[];
  signedIn: boolean;
  billingEnabled: boolean;
  razorpayMode: "test" | "live";
  currentPlanKey: string;
  isPaid: boolean;
  cancelAtPeriodEnd: boolean;
};

export function PricingPlans({
  plans,
  signedIn,
  billingEnabled,
  razorpayMode,
  currentPlanKey,
  isPaid,
  cancelAtPeriodEnd,
}: Props) {
  const router = useRouter();
  const [interval, setInterval] = useState<"MONTHLY" | "ANNUAL">("MONTHLY");
  const [loadingPlanKey, setLoadingPlanKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const freePlan = plans.find((p) => !p.isPaid) ?? null;
  const paidPlan =
    plans.find((p) => p.isPaid && p.interval === interval) ??
    plans.find((p) => p.isPaid) ??
    null;

  const hasMonthly = plans.some((p) => p.isPaid && p.interval === "MONTHLY");
  const hasAnnual = plans.some((p) => p.isPaid && p.interval === "ANNUAL");

  async function startCheckout(plan: PublicPlan) {
    setError(null);
    if (!signedIn) {
      router.push("/login?next=%2Fpricing");
      return;
    }
    setLoadingPlanKey(plan.key);
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planKey: plan.key }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error ?? "Unable to start checkout.");
        return;
      }

      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded || !window.Razorpay) {
        setError(
          "Could not load Razorpay Checkout. Check your network connection or content blockers."
        );
        return;
      }

      const checkout = new window.Razorpay({
        key: data.keyId,
        subscription_id: data.razorpaySubscriptionId,
        name: "Tech Epitome",
        description: data.planName,
        prefill: data.prefill,
        theme: { color: "#6366f1" },
        handler: async (paymentResp: {
          razorpay_payment_id: string;
          razorpay_subscription_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyRes = await fetch("/api/billing/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(paymentResp),
            });
            const verifyData = await verifyRes.json().catch(() => ({}));
            if (!verifyRes.ok) {
              setError(
                verifyData.error ??
                  "Payment received, awaiting server confirmation. Please refresh Billing shortly."
              );
              return;
            }
            if (verifyData.activated) {
              toast.success("Learn Pro is now active. Enjoy an ad-free experience!");
            } else {
              toast.info(
                "Payment submitted. Your subscription status will update as soon as Razorpay confirms it."
              );
            }
            router.push("/settings/billing");
            router.refresh();
          } catch {
            setError(
              "Could not verify payment right now. Do not pay again — check Billing in a moment."
            );
          } finally {
            setLoadingPlanKey(null);
          }
        },
        modal: {
          ondismiss: () => {
            setLoadingPlanKey(null);
          },
        },
      });

      checkout.on("payment.failed", () => {
        setError("Payment failed or was cancelled. You have not been charged.");
        setLoadingPlanKey(null);
      });

      checkout.open();
    } catch {
      setError("Network error starting checkout. Please try again.");
      setLoadingPlanKey(null);
    }
  }

  const paidPriceLabel = paidPlan
    ? formatMinorAmount(paidPlan.priceMinor, paidPlan.currency)
    : null;
  const isCurrentPaidPlan =
    Boolean(paidPlan && isPaid && currentPlanKey === paidPlan.key && !cancelAtPeriodEnd);

  return (
    <div className="space-y-6">
      {hasMonthly && hasAnnual && (
        <div className="flex justify-center">
          <div
            role="group"
            aria-label="Billing interval"
            className="inline-flex rounded-lg border border-border bg-muted/40 p-1"
          >
            {(["MONTHLY", "ANNUAL"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={interval === option}
                onClick={() => setInterval(option)}
                className={cn(
                  "rounded-md px-4 py-1.5 text-sm font-medium transition-colors",
                  interval === option
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {option === "MONTHLY" ? "Monthly" : "Annual"}
              </button>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mx-auto max-w-4xl rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      {billingEnabled && razorpayMode === "test" && (
        <div className="mx-auto max-w-4xl rounded-lg border border-warning/40 bg-warning/10 px-4 py-2.5 text-center text-xs text-warning">
          Razorpay is currently in <strong>test mode</strong>. No real money is charged.
        </div>
      )}

      <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
        {/* Free Plan */}
        {freePlan && (
          <article className="flex flex-col rounded-xl border border-border bg-card p-6">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-xl font-semibold">{freePlan.name}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {freePlan.description}
                </p>
              </div>
              {!isPaid && signedIn && <Badge variant="outline">Current</Badge>}
            </div>

            <div className="mt-6 flex items-baseline gap-1">
              <span className="text-3xl font-bold tracking-tight">Free</span>
              <span className="text-sm text-muted-foreground">· supported by ads</span>
            </div>

            <ul className="mt-6 flex-1 space-y-3 text-sm">
              {freePlan.features.map((feature) => (
                <li key={feature} className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8">
              {signedIn ? (
                <Button asChild variant="outline" className="w-full">
                  <Link href="/dashboard">Go to dashboard</Link>
                </Button>
              ) : (
                <Button asChild variant="outline" className="w-full">
                  <Link href="/signup">Start free</Link>
                </Button>
              )}
            </div>
          </article>
        )}

        {/* Paid Plan */}
        {paidPlan && (
          <article className="flex flex-col rounded-xl border border-primary/45 border-t-2 border-t-primary bg-card p-6 shadow-raised">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-xl font-semibold">{paidPlan.name}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {paidPlan.description}
                </p>
              </div>
              {isCurrentPaidPlan ? (
                <Badge className="bg-primary text-primary-foreground">Current</Badge>
              ) : (
                <Badge variant="outline" className="border-primary/40 text-primary">
                  Ad-free
                </Badge>
              )}
            </div>

            <div className="mt-6 flex items-baseline gap-1.5">
              {paidPriceLabel ? (
                <>
                  <span className="text-3xl font-bold tracking-tight tabular-nums">
                    {paidPriceLabel}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    / {paidPlan.interval === "ANNUAL" ? "year" : "month"}
                  </span>
                </>
              ) : (
                <span className="text-lg font-medium text-muted-foreground">
                  Pricing not configured yet
                </span>
              )}
            </div>

            <ul className="mt-6 flex-1 space-y-3 text-sm">
              {paidPlan.features.map((feature) => (
                <li key={feature} className="flex items-start gap-2.5">
                  <Check
                    className="mt-0.5 size-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8 space-y-2">
              {isCurrentPaidPlan ? (
                <Button asChild variant="outline" className="w-full">
                  <Link href="/settings/billing">Manage subscription</Link>
                </Button>
              ) : !billingEnabled || !paidPlan.purchasable ? (
                <Button disabled className="w-full">
                  Subscriptions opening soon
                </Button>
              ) : (
                <Button
                  type="button"
                  className="w-full"
                  disabled={loadingPlanKey !== null}
                  onClick={() => startCheckout(paidPlan)}
                >
                  {loadingPlanKey === paidPlan.key ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      Starting checkout...
                    </>
                  ) : signedIn ? (
                    `Switch to ${paidPlan.name}`
                  ) : (
                    `Sign in to subscribe`
                  )}
                </Button>
              )}

              <p className="flex items-center justify-center gap-1.5 text-[0.7rem] text-muted-foreground">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Secured by Razorpay · Verified server-side
              </p>
            </div>
          </article>
        )}
      </div>
    </div>
  );
}
