"use client";

import { useState } from "react";
import Link from "next/link";

import { useAdContext } from "@/components/ads/ad-provider";
import { Button } from "@/components/ui/button";

/**
 * Learn-only advertising consent banner.
 *
 * Never renders on Campus, never renders for Paid or Admin users, and never
 * renders when ads are disabled. Gives clear, balanced choices for declining,
 * allowing non-personalized ads, or allowing personalized ads.
 */
export function ConsentBanner() {
  const ctx = useAdContext();
  const [customizing, setCustomizing] = useState(false);
  const [allowAds, setAllowAds] = useState(ctx?.consent?.ads ?? false);
  const [allowPersonalized, setAllowPersonalized] = useState(
    ctx?.consent?.personalized ?? false
  );

  if (
    !ctx ||
    !ctx.adsConfigured ||
    ctx.isCampus ||
    ctx.isAdFree ||
    !ctx.bannerOpen
  ) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-label="Advertising privacy preferences"
      aria-modal="false"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-card/98 p-4 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-card/95"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl space-y-1.5">
          <h2 className="text-sm font-semibold text-foreground">
            Advertising preferences for Learn Free
          </h2>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Learn Free may display restrained ads on approved reading and discovery
            pages. Campus, coding editors, exams, and interviews are always ad-free.
            You can allow non-personalized ads, allow personalized ads, or decline.
            Prefer no ads?{" "}
            <Link href="/pricing" className="underline underline-offset-2 hover:text-foreground">
              See Learn Pro
            </Link>
            .
          </p>

          {customizing && (
            <div className="mt-3 space-y-2 rounded-md border border-border bg-muted/30 p-3 text-xs">
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={allowAds}
                  onChange={(e) => {
                    setAllowAds(e.target.checked);
                    if (!e.target.checked) setAllowPersonalized(false);
                  }}
                  className="mt-0.5"
                />
                <span>
                  <strong className="font-medium text-foreground">
                    Allow ads on approved Learn pages
                  </strong>{" "}
                  — Loads Google AdSense for manual slots only.
                </span>
              </label>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={allowPersonalized}
                  disabled={!allowAds}
                  onChange={(e) => setAllowPersonalized(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <strong className="font-medium text-foreground">
                    Allow personalized ads
                  </strong>{" "}
                  — Lets advertising cookies tailor ads (`ad_user_data`,
                  `ad_personalization`). Off means non-personalized ads only.
                </span>
              </label>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {customizing ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setCustomizing(false)}
              >
                Back
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  ctx.saveConsent({
                    ads: allowAds,
                    personalized: allowAds && allowPersonalized,
                  })
                }
              >
                Save preferences
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setCustomizing(true)}
              >
                Customize
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => ctx.saveConsent({ ads: false, personalized: false })}
              >
                Decline ads
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => ctx.saveConsent({ ads: true, personalized: false })}
              >
                Non-personalized
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => ctx.saveConsent({ ads: true, personalized: true })}
              >
                Allow all
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
