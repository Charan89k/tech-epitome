import { describe, expect, it } from "vitest";

import {
  generateOtpCode,
  hashChallengeToken,
  hashOtpCode,
  maskEmail,
  signOtpCompletionProof,
  verifyOtpCompletionProof,
  verifyOtpHash,
} from "./otp";

const SECRET = "test_auth_secret_0123456789abcdef0123456789";

describe("email OTP crypto helpers", () => {
  it("generates 6-digit numeric codes", () => {
    for (let i = 0; i < 20; i++) {
      expect(generateOtpCode()).toMatch(/^\d{6}$/);
    }
  });

  it("verifies valid OTP bound to challenge ID and rejects wrong code/challenge", () => {
    const code = "482910";
    const hash = hashOtpCode("ch_1", code, SECRET);

    expect(verifyOtpHash("ch_1", code, hash, SECRET)).toBe(true);
    expect(verifyOtpHash("ch_1", "482911", hash, SECRET)).toBe(false);
    expect(verifyOtpHash("ch_2", code, hash, SECRET)).toBe(false);
    expect(verifyOtpHash("ch_1", code, hash, "wrong_secret")).toBe(false);
    expect(verifyOtpHash("ch_1", "12345", hash, SECRET)).toBe(false);
  });

  it("hashes challenge tokens deterministically as SHA-256 hex", () => {
    expect(hashChallengeToken("tok")).toMatch(/^[a-f0-9]{64}$/);
  });

  it("signs and verifies short-lived completion proofs and rejects expired/tampered ones", () => {
    const now = 1_700_000_000;
    const proof = signOtpCompletionProof({
      challengeId: "ch_1",
      userId: "user_1",
      expUnix: now + 60,
      secret: SECRET,
    });
    expect(verifyOtpCompletionProof(proof, SECRET, now)).toEqual({
      challengeId: "ch_1",
      userId: "user_1",
    });
    expect(verifyOtpCompletionProof(proof, SECRET, now + 120)).toBeNull();
    expect(verifyOtpCompletionProof(proof.slice(0, -1) + "X", SECRET, now)).toBeNull();
  });

  it("masks destination emails safely", () => {
    expect(maskEmail("charan@gmail.com")).toBe("c***n@gmail.com");
    expect(maskEmail("ab@techepitome.in")).toBe("a***@techepitome.in");
    expect(maskEmail("invalid")).toBe("***");
  });
});
