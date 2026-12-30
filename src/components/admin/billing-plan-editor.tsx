"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updatePlanAction, type UpdatePlanState } from "@/app/(shell)/admin/billing/actions";

type PlanRow = {
  id: string;
  key: string;
  name: string;
  description: string;
  interval: "MONTHLY" | "ANNUAL" | null;
  priceMinor: number | null;
  currency: string;
  isPaid: boolean;
  providerPlanId: string | null;
  active: boolean;
};

const INITIAL: UpdatePlanState = { ok: false, message: "" };

export function BillingPlanEditor({ plan }: { plan: PlanRow }) {
  const [state, action, pending] = useActionState(updatePlanAction, INITIAL);

  return (
    <form action={action} className="space-y-3 rounded-lg border border-border bg-background/50 p-4">
      <input type="hidden" name="planId" value={plan.id} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-mono text-xs text-muted-foreground">
            {plan.key} {plan.interval ? `· ${plan.interval}` : "· FREE"}
          </p>
        </div>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" name="active" defaultChecked={plan.active} />
          Active
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`plan-name-${plan.id}`} className="text-xs font-medium">
            Display name
          </label>
          <Input
            id={`plan-name-${plan.id}`}
            name="name"
            defaultValue={plan.name}
            required
            className="mt-1"
          />
        </div>
        <div>
          <label htmlFor={`plan-currency-${plan.id}`} className="text-xs font-medium">
            Currency
          </label>
          <Input
            id={`plan-currency-${plan.id}`}
            name="currency"
            defaultValue={plan.currency}
            maxLength={3}
            required
            className="mt-1 uppercase"
          />
        </div>
      </div>

      <div>
        <label htmlFor={`plan-desc-${plan.id}`} className="text-xs font-medium">
          Description
        </label>
        <Input
          id={`plan-desc-${plan.id}`}
          name="description"
          defaultValue={plan.description}
          required
          className="mt-1"
        />
      </div>

      {plan.isPaid && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`plan-price-${plan.id}`} className="text-xs font-medium">
              Price in minor units (paise for INR)
            </label>
            <Input
              id={`plan-price-${plan.id}`}
              name="priceMinor"
              type="number"
              min={1}
              defaultValue={plan.priceMinor ?? ""}
              placeholder="e.g. 19900 for ₹199"
              className="mt-1 tabular-nums"
            />
          </div>
          <div>
            <label htmlFor={`plan-provider-${plan.id}`} className="text-xs font-medium">
              Razorpay plan ID
            </label>
            <Input
              id={`plan-provider-${plan.id}`}
              name="providerPlanId"
              defaultValue={plan.providerPlanId ?? ""}
              placeholder="plan_..."
              className="mt-1 font-mono text-xs"
            />
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {state.message ? (
          <p
            role="status"
            className={state.ok ? "text-xs text-success" : "text-xs text-destructive"}
          >
            {state.message}
          </p>
        ) : (
          <span />
        )}
        <Button type="submit" size="sm" disabled={pending}>
          {pending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
          Save plan
        </Button>
      </div>
    </form>
  );
}
