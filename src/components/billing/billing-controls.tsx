"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type Props = {
  subscriptionId: string;
  planName: string;
  periodEndLabel: string | null;
  billingEnabled: boolean;
};

export function CancelSubscriptionButton({
  subscriptionId,
  planName,
  periodEndLabel,
  billingEnabled,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [atPeriodEnd, setAtPeriodEnd] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmCancel() {
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/billing/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscriptionId, atPeriodEnd }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error ?? "Could not cancel subscription.");
        return;
      }
      toast.success(
        atPeriodEnd
          ? "Cancellation scheduled for the end of your current billing period."
          : "Subscription cancelled immediately."
      );
      setOpen(false);
      router.refresh();
    } catch {
      setError("Network error while cancelling subscription.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" disabled={!billingEnabled}>
          Cancel subscription
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel {planName}?</DialogTitle>
          <DialogDescription>
            Choose when your cancellation takes effect. Refunds are not issued
            automatically upon cancellation.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2 text-sm">
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3">
            <input
              type="radio"
              name="cancel-timing"
              checked={atPeriodEnd}
              onChange={() => setAtPeriodEnd(true)}
              className="mt-1"
            />
            <span>
              <strong className="font-medium">At end of billing period</strong>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {periodEndLabel
                  ? `Stay ad-free until ${periodEndLabel}, with no further renewals.`
                  : "Keep ad-free access until the current paid cycle ends."}
              </span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3">
            <input
              type="radio"
              name="cancel-timing"
              checked={!atPeriodEnd}
              onChange={() => setAtPeriodEnd(false)}
              className="mt-1"
            />
            <span>
              <strong className="font-medium">Cancel immediately</strong>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Stops future billing right away and reverts your Learn account to
                Free. Campus remains ad-free.
              </span>
            </span>
          </label>
        </div>

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setOpen(false)}
            disabled={submitting}
          >
            Keep subscription
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={confirmCancel}
            disabled={submitting}
          >
            {submitting && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            Confirm cancellation
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
