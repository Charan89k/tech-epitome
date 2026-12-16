import { describe, expect, it } from "vitest";

import { orderPaper } from "./shuffle";

const paper = Array.from({ length: 12 }, (_, i) => ({
  key: `q${i + 1}`,
  type: i === 0 ? "TRUE_FALSE" : "MULTIPLE_CHOICE",
  options: ["a", "b", "c", "d"].map((id) => ({ id, text: `${id}${i}` })),
}));
const keys = (p: { key: string }[]) => p.map((q) => q.key);
const both = { shuffleQuestions: true, shuffleOptions: true };

describe("orderPaper", () => {
  it("leaves the paper alone when both rules are off", () => {
    const off = { shuffleQuestions: false, shuffleOptions: false };
    expect(orderPaper(paper, off, "attempt-1")).toEqual(paper);
  });

  it("gives one attempt the same order every time, and attempts different orders", () => {
    const first = orderPaper(paper, both, "attempt-1");
    expect(orderPaper(paper, both, "attempt-1")).toEqual(first);
    expect(keys(orderPaper(paper, both, "attempt-2"))).not.toEqual(keys(first));
    expect(keys(first)).not.toEqual(keys(paper));
  });

  it("loses nothing, and keeps each option with its own question", () => {
    const out = orderPaper(paper, both, "attempt-1");
    expect(keys(out).sort()).toEqual(keys(paper).sort());
    for (const q of out) {
      const original = paper.find((p) => p.key === q.key)!;
      expect([...q.options].sort((a, b) => (a.id < b.id ? -1 : 1))).toEqual(
        original.options
      );
    }
  });

  it("never reorders true or false, and does not change the input", () => {
    const before = structuredClone(paper);
    const out = orderPaper(paper, both, "attempt-1");
    expect(out.find((q) => q.key === "q1")!.options).toEqual(paper[0]!.options);
    expect(paper).toEqual(before);
  });
});
