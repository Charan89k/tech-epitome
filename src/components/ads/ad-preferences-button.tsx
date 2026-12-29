"use client";

import { useAdContext } from "@/components/ads/ad-provider";

/** Small link-style button to reopen the Learn advertising consent dialog. */
export function AdPreferencesButton({ className }: { className?: string }) {
  const ctx = useAdContext();
  if (!ctx || !ctx.adsConfigured || ctx.isCampus || ctx.isAdFree) {
    return null;
  }
  return (
    <button
      type="button"
      onClick={() => ctx.setBannerOpen(true)}
      className={
        className ??
        "text-xs text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground"
      }
    >
      Ad privacy preferences
    </button>
  );
}
