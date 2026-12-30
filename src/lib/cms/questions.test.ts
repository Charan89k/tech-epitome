import { describe, expect, it } from "vitest";

import {
  canAccessCmsQuestion,
  canTransitionStatus,
  evaluateQuestionQuality,
} from "./questions";

describe("canAccessCmsQuestion", () => {
  it("allows anonymous and Free users to read published LEARN_FREE questions", () => {
    const q = {
      status: "PUBLISHED" as const,
      destinations: ["LEARN_FREE" as const],
      institutionId: null,
      createdById: "admin1",
    };
    expect(
      canAccessCmsQuestion({ actor: null, entitlement: { isPaid: false }, question: q }).allowed
    ).toBe(true);
    expect(
      canAccessCmsQuestion({
        actor: { id: "u1", role: "USER", activeInstitutionIds: [] },
        entitlement: { isPaid: false },
        question: q,
      }).allowed
    ).toBe(true);
  });

  it("blocks anonymous and Free/expired users from LEARN_PAID questions", () => {
    const q = {
      status: "PUBLISHED" as const,
      destinations: ["LEARN_PAID" as const],
      institutionId: null,
      createdById: "admin1",
    };
    expect(
      canAccessCmsQuestion({ actor: null, entitlement: { isPaid: false }, question: q })
    ).toEqual({ allowed: false, reason: "unauthenticated" });
    expect(
      canAccessCmsQuestion({
        actor: { id: "u1", role: "USER", activeInstitutionIds: [] },
        entitlement: { isPaid: false },
        question: q,
      })
    ).toEqual({ allowed: false, reason: "paid_required" });
    expect(
      canAccessCmsQuestion({
        actor: { id: "u1", role: "USER", activeInstitutionIds: [] },
        entitlement: { isPaid: true },
        question: q,
      })
    ).toEqual({ allowed: true, reason: "learn_paid" });
  });

  it("isolates CAMPUS_INSTITUTION questions strictly per college", () => {
    const q = {
      status: "PUBLISHED" as const,
      destinations: ["CAMPUS_INSTITUTION" as const],
      institutionId: "college-a",
      createdById: "faculty-a",
    };
    expect(
      canAccessCmsQuestion({
        actor: { id: "student-b", role: "USER", activeInstitutionIds: ["college-b"] },
        entitlement: { isPaid: true },
        question: q,
      })
    ).toEqual({ allowed: false, reason: "wrong_institution" });

    expect(
      canAccessCmsQuestion({
        actor: { id: "student-a", role: "USER", activeInstitutionIds: ["college-a"] },
        entitlement: { isPaid: false },
        question: q,
      })
    ).toEqual({ allowed: true, reason: "campus_institution" });
  });

  it("blocks unpublished drafts from non-author non-admin users", () => {
    const q = {
      status: "DRAFT" as const,
      destinations: ["LEARN_FREE" as const],
      institutionId: null,
      createdById: "author-1",
    };
    expect(
      canAccessCmsQuestion({
        actor: { id: "other", role: "USER", activeInstitutionIds: [] },
        entitlement: { isPaid: true },
        question: q,
      })
    ).toEqual({ allowed: false, reason: "not_published" });
    expect(
      canAccessCmsQuestion({
        actor: { id: "admin", role: "ADMIN", activeInstitutionIds: [] },
        entitlement: { isPaid: false },
        question: q,
      })
    ).toEqual({ allowed: true, reason: "admin" });
  });
});

describe("lifecycle & quality checks", () => {
  it("enforces allowed status transitions", () => {
    expect(canTransitionStatus("DRAFT", "IN_REVIEW")).toBe(true);
    expect(canTransitionStatus("IN_REVIEW", "APPROVED")).toBe(true);
    expect(canTransitionStatus("PUBLISHED", "ARCHIVED")).toBe(true);
    expect(canTransitionStatus("ARCHIVED", "PUBLISHED")).toBe(false);
    expect(canTransitionStatus("DRAFT", "DRAFT")).toBe(false);
  });

  it("blocks publishing MCQ without valid answer or coding without tests", () => {
    const badMcq = evaluateQuestionQuality({
      type: "MCQ_SINGLE",
      title: "Bad MCQ",
      difficulty: "EASY",
      destinations: ["LEARN_FREE"],
      tags: [],
      marks: 1,
      negativeMarks: 0,
      source: "Original",
      statement: "What is 1 + 1?",
      assets: [],
      options: [{ id: "A", text: "1" }, { id: "B", text: "2" }],
      correctOptionIds: [],
    });
    expect(badMcq.publishable).toBe(false);

    const badCoding = evaluateQuestionQuality({
      type: "CODING",
      title: "No Tests Problem",
      difficulty: "MEDIUM",
      destinations: ["LEARN_PAID"],
      tags: ["rust"],
      marks: 10,
      negativeMarks: 0,
      source: "Original",
      statement: "Implement a binary search function in Rust.",
      assets: [],
      languages: ["rust"],
      testCases: [],
    });
    expect(badCoding.publishable).toBe(false);

    const goodCoding = evaluateQuestionQuality({
      type: "CODING",
      title: "Two Sum in Rust",
      difficulty: "EASY",
      destinations: ["LEARN_FREE"],
      subjectId: "s1",
      topicId: "t1",
      tags: ["rust", "arrays"],
      marks: 10,
      negativeMarks: 0,
      source: "Original",
      statement: "Return indices of two numbers that add up to target.",
      explanation: "Use a HashMap to store seen complements in O(n).",
      inputFormat: "n and array followed by target",
      outputFormat: "Two indices",
      assets: [],
      languages: ["rust"],
      testCases: [
        { input: "4\n2 7 11 15\n9", expectedOutput: "0 1", isHidden: false, weight: 1 },
        { input: "3\n3 2 4\n6", expectedOutput: "1 2", isHidden: true, weight: 2 },
      ],
    });
    expect(goodCoding.publishable).toBe(true);
    expect(goodCoding.score).toBe(100);
  });
});
