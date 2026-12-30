import { AdSlot } from "@/components/ads/ad-slot";
import { getAdSlotId, type AdSlotKey } from "@/lib/ads/config";
import { getServerAdContext } from "@/lib/ads/server";

type Props = {
  slot: AdSlotKey;
  /** Optional explicit pathname from the page/layout for double verification. */
  pathname?: string;
  className?: string;
};

/**
 * Server-gated ad slot wrapper. Checks entitlements, role, Campus isolation,
 * route allowlist, and configuration on the server before emitting anything.
 */
export async function ServerAdSlot({ slot, pathname, className }: Props) {
  const ctx = await getServerAdContext(pathname);
  const slotId = getAdSlotId(slot);

  if (
    !ctx.adsConfigured ||
    !ctx.clientId ||
    !slotId ||
    ctx.isCampus ||
    ctx.isAdmin ||
    ctx.isAdFree ||
    !ctx.routeEligible
  ) {
    return null;
  }

  return <AdSlot slot={slot} className={className} />;
}
