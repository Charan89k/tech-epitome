import { createHash } from "node:crypto";

/**
 * Per-attempt question and option order.
 *
 * The order is derived from the attempt's id, never stored: a reload or a
 * second device shows the same paper, and two students, or two attempts by
 * one student, usually see different ones. Keys and option ids do not
 * change, so saving, grading and staff review work on the paper as written.
 */

function rank(seed: string, id: string): string {
  return createHash("sha256").update(`${seed}:${id}`).digest("hex");
}

function shuffled<T>(items: readonly T[], seed: string, idOf: (item: T) => string): T[] {
  return items
    .map((item) => ({ item, rank: rank(seed, idOf(item)) }))
    .sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0))
    .map(({ item }) => item);
}

type Shufflable = {
  key: string;
  type: string | null;
  options: { id: string; text: string }[];
};

export function orderPaper<Q extends Shufflable>(
  questions: readonly Q[],
  rules: { shuffleQuestions: boolean; shuffleOptions: boolean },
  attemptId: string
): Q[] {
  const ordered = rules.shuffleQuestions
    ? shuffled(questions, attemptId, (q) => q.key)
    : [...questions];
  if (!rules.shuffleOptions) return ordered;
  return ordered.map((q) =>
    // "True" before "False" is a convention, not a hint.
    q.type === "TRUE_FALSE"
      ? q
      : { ...q, options: shuffled(q.options, `${attemptId}:${q.key}`, (o) => o.id) }
  );
}
