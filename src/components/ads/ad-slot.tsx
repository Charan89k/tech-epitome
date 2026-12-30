"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

import { AD_SLOTS, getAdSlotId, isAdEligiblePathname, type AdSlotKey } from "@/lib/ads/config";
import { productForPath } from "@/lib/navigation";
import { useAdContext } from "@/components/ads/ad-provider";
import { cn } from "@/lib/utils";

type Props = {
  slot: AdSlotKey;
  className?: string;
};

/**
 * Manual Google AdSense slot.
 *
 * Strictly fails closed: renders nothing if the AdContext is missing, if on
 * Campus, if the route is not in the explicit allowlist, if the user is paid
 * or admin, if ads are disabled, if no slot ID is configured, or if consent
 * has not been granted.
 */
export function AdSlot({ slot, className }: Props) {
  const ctx = useAdContext();
  const pathname = usePathname();
  const pushedRef = useRef(false);
  const slotId = getAdSlotId(slot);
  const spec = AD_SLOTS[slot];

  const eligibleHere = Boolean(
    ctx &&
      ctx.canRenderAdHere &&
      ctx.clientId &&
      slotId &&
      productForPath(pathname) !== "campus" &&
      isAdEligiblePathname(pathname)
  );

  useEffect(() => {
    // Reset push marker when navigating between eligible routes.
    pushedRef.current = false;
  }, [pathname, slotId]);

  useEffect(() => {
    if (!eligibleHere || !ctx?.scriptReady || pushedRef.current) return;
    if (typeof window === "undefined") return;
    try {
      const config: Record<string, unknown> = {};
      if (!ctx.consent?.personalized) {
        config.params = { npa: "1" };
      }
      window.adsbygoogle = window.adsbygoogle ?? [];
      window.adsbygoogle.push(config);
      pushedRef.current = true;
    } catch {
      // Never let an ad failure affect the learning experience.
    }
  }, [eligibleHere, ctx?.scriptReady, ctx?.consent?.personalized, pathname]);

  if (!eligibleHere || !ctx?.clientId || !slotId) {
    return null;
  }

  return (
    <aside
      aria-label="Advertisement"
      data-ad-slot={slot}
      data-ad-personalized={ctx.consent?.personalized ? "true" : "false"}
      className={cn(
        "my-6 overflow-hidden rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-center",
        className
      )}
    >
      <p className="mb-1.5 text-[0.65rem] font-medium tracking-wider text-muted-foreground uppercase">
        {spec.label}
      </p>
      <div
        className="mx-auto flex w-full items-center justify-center overflow-hidden"
        style={{ minHeight: spec.minHeightPx }}
      >
        <ins
          key={`${pathname}-${slotId}`}
          className="adsbygoogle block w-full"
          style={{ display: "block" }}
          data-ad-client={ctx.clientId}
          data-ad-slot={slotId}
          data-ad-format={spec.format}
          data-full-width-responsive="true"
        />
      </div>
    </aside>
  );
}
