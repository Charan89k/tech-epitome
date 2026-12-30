import type { Metadata } from "next";
import Link from "next/link";
import { Building2, ShieldCheck } from "lucide-react";

import { PricingPlans } from "@/components/billing/pricing-plans";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/session";
import { getEnv, isBillingEnabled } from "@/lib/env";
import { listActivePlans } from "@/services/billing";
import { getUserEntitlements } from "@/services/entitlements";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Compare Learn Free and ad-free Learn Pro plans. Tech Epitome Campus is sponsored by colleges and stays permanently ad-free.",
  alternates: { canonical: "/pricing" },
};

export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const [user, plans] = await Promise.all([getCurrentUser(), listActivePlans()]);
  const entitlements = await getUserEntitlements(user?.id);
  const env = getEnv();

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
      <header className="mx-auto max-w-2xl text-center">
        <p className="label-mono tracking-wider uppercase">Learn plans</p>
        <h1 className="display mt-3 text-4xl sm:text-5xl">
          Learn free, or go ad-free
        </h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          Every course, problem, visualizer, and AI tutor limit is available on Learn
          Free with restrained ads on approved reading pages. Upgrade to Learn Pro
          only if you want a completely ad-free Learn experience.
        </p>
      </header>

      <div className="mt-10">
        <PricingPlans
          plans={plans}
          signedIn={Boolean(user)}
          billingEnabled={isBillingEnabled()}
          razorpayMode={env.RAZORPAY_MODE}
          currentPlanKey={entitlements.planKey}
          isPaid={entitlements.isPaid}
          cancelAtPeriodEnd={entitlements.cancelAtPeriodEnd}
        />
      </div>

      {/* Campus independence guarantee */}
      <section className="mx-auto mt-12 grid max-w-4xl gap-4 rounded-xl border border-border bg-card p-6 sm:grid-cols-[auto_1fr_auto] sm:items-center">
        <span className="flex size-11 items-center justify-center rounded-xl border border-border bg-muted/50 text-primary">
          <Building2 className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-base font-semibold">
            Tech Epitome Campus is permanently ad-free
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Students, faculty, and placement staff never see advertisements in
            Campus — regardless of whether they hold a Free or Paid Learn account.
            No personal subscription is required for college classes, exams, or
            interviews.
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="shrink-0">
          <Link href="/campus/login">Open Campus</Link>
        </Button>
      </section>

      <section className="mx-auto mt-8 grid max-w-4xl gap-6 border-t border-border pt-8 text-sm sm:grid-cols-2">
        <div>
          <h3 className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
            Server-verified entitlements
          </h3>
          <p className="mt-1.5 text-muted-foreground">
            Subscriptions are activated only after Razorpay signature and API
            verification, and confirmed asynchronously through signed webhooks.
          </p>
        </div>
        <div>
          <h3 className="font-semibold">Flexible cancellation</h3>
          <p className="mt-1.5 text-muted-foreground">
            Cancel anytime from Settings → Billing. When you cancel at the end of
            your billing period, Learn stays ad-free until your paid period ends.
          </p>
        </div>
      </section>
    </div>
  );
}
