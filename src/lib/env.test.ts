import { afterEach, describe, expect, it, vi } from "vitest";

import { getEnv, resetEnvForTests } from "./env";

describe("TUTOR_CONVERSATION_RETENTION_DAYS", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetEnvForTests();
  });

  const days = (value: string) => {
    vi.stubEnv("SKIP_ENV_VALIDATION", "false");
    vi.stubEnv("TUTOR_CONVERSATION_RETENTION_DAYS", value);
    resetEnvForTests();
    return getEnv().TUTOR_CONVERSATION_RETENTION_DAYS;
  };

  it("treats an empty value as unset, so retention stays off", () => {
    expect(days("")).toBeUndefined();
  });

  it("reads a number of days", () => {
    expect(days("30")).toBe(30);
  });

  it("refuses a period too short to be deliberate", () => {
    expect(() => days("3")).toThrow(/TUTOR_CONVERSATION_RETENTION_DAYS/);
  });
});

describe("Razorpay billing env validation", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetEnvForTests();
  });

  function stubBase() {
    vi.stubEnv("SKIP_ENV_VALIDATION", "false");
    vi.stubEnv("DATABASE_URL", "postgresql://u:p@localhost:5432/db");
    vi.stubEnv("AUTH_SECRET", "a".repeat(40));
  }

  it("rejects live key in test mode", () => {
    stubBase();
    vi.stubEnv("RAZORPAY_MODE", "test");
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_live_123456");
    resetEnvForTests();
    expect(() => getEnv()).toThrow(/RAZORPAY_MODE is 'test'/);
  });

  it("rejects test key in live mode", () => {
    stubBase();
    vi.stubEnv("RAZORPAY_MODE", "live");
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_123456");
    resetEnvForTests();
    expect(() => getEnv()).toThrow(/RAZORPAY_MODE is 'live'/);
  });

  it("rejects BILLING_ENABLED=true without credentials and webhook secret", () => {
    stubBase();
    vi.stubEnv("BILLING_ENABLED", "true");
    vi.stubEnv("RAZORPAY_MODE", "test");
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_123456");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "secret_123456");
    vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", "");
    resetEnvForTests();
    expect(() => getEnv()).toThrow(/RAZORPAY_WEBHOOK_SECRET/);
  });
});
