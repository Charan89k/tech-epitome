import { describe, expect, it } from "vitest";

import {
  computeGracePeriodEnd,
  formatMinorAmount,
  fromUnixSeconds,
  isPlanPurchasable,
} from "./plans";

describe("formatMinorAmount", () => {
  it("formats INR paise cleanly without float drift", () => {
    expect(formatMinorAmount(19900, "INR")).toBe("₹199");
    expect(formatMinorAmount(19950, "INR")).toBe("₹199.50");
  });

  it("returns null when price is unconfigured", () => {
    expect(formatMinorAmount(null, "INR")).toBeNull();
    expect(formatMinorAmount(undefined, "INR")).toBeNull();
  });

  it("formats USD cents cleanly", () => {
    expect(formatMinorAmount(900, "USD")).toBe("$9");
  });
});

describe("isPlanPurchasable", () => {
  it("requires paid, active, positive priceMinor, and providerPlanId", () => {
    expect(
      isPlanPurchasable({
        isPaid: true,
        active: true,
        priceMinor: 19900,
        providerPlanId: "plan_123",
      })
    ).toBe(true);

    expect(
      isPlanPurchasable({
        isPaid: false,
        active: true,
        priceMinor: 19900,
        providerPlanId: "plan_123",
      })
    ).toBe(false);

    expect(
      isPlanPurchasable({
        isPaid: true,
        active: true,
        priceMinor: null,
        providerPlanId: "plan_123",
      })
    ).toBe(false);

    expect(
      isPlanPurchasable({
        isPaid: true,
        active: true,
        priceMinor: 19900,
        providerPlanId: null,
      })
    ).toBe(false);

    expect(
      isPlanPurchasable({
        isPaid: true,
        active: false,
        priceMinor: 19900,
        providerPlanId: "plan_123",
      })
    ).toBe(false);
  });
});

describe("computeGracePeriodEnd", () => {
  it("adds clamped integer days", () => {
    const start = new Date("2026-12-01T00:00:00.000Z");
    expect(computeGracePeriodEnd(start, 3).toISOString()).toBe(
      "2026-12-04T00:00:00.000Z"
    );
    expect(computeGracePeriodEnd(start, -5).toISOString()).toBe(
      "2026-12-01T00:00:00.000Z"
    );
    expect(computeGracePeriodEnd(start, 99).toISOString()).toBe(
      "2026-12-31T00:00:00.000Z"
    );
  });
});

describe("fromUnixSeconds", () => {
  it("converts positive unix timestamps and rejects invalid ones", () => {
    expect(fromUnixSeconds(1700000000)?.getTime()).toBe(1700000000000);
    expect(fromUnixSeconds(0)).toBeNull();
    expect(fromUnixSeconds(null)).toBeNull();
    expect(fromUnixSeconds(undefined)).toBeNull();
  });
});
