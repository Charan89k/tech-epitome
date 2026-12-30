"use client";

import { useState, useTransition } from "react";
import { Check, Lightbulb, Loader2, Lock } from "lucide-react";

import {
  revealHintAction,
  unlockPaidHintAction,
} from "@/app/(shell)/problems/actions";
import { EpiBitsBadge } from "@/components/gamification/epibits-badge";
import { Button } from "@/components/ui/button";

export interface PaidHintSlot {
  level: number;
  label: string;
  cost: number;
  hasContent: boolean;
  purchased: boolean;
  body: string | null;
}

/**
 * Progressive hints with EpiBits (EB) economy.
 *
 * - Levels 1..3: Gentle Nudge (2 EB), Approach (4 EB), Detailed Guidance (6 EB).
 * - Confirm-before-spend dialog inline prevents accidental debits.
 * - Reopening an already-purchased hint is always free.
 * - Unpublished/empty hints are clearly marked and never charged.
 */
export function HintLadder({
  slug,
  totalHints,
  initiallyRevealed,
  signedIn,
  epibitsBalance,
  paidHints,
}: {
  slug: string;
  totalHints: number;
  initiallyRevealed: number;
  signedIn: boolean;
  epibitsBalance?: number;
  paidHints?: PaidHintSlot[];
}) {
  // Paid EpiBits mode when `paidHints` is supplied.
  if (paidHints && paidHints.length > 0) {
    return (
      <PaidHintLadder
        slug={slug}
        signedIn={signedIn}
        initialBalance={epibitsBalance ?? 0}
        initialHints={paidHints}
      />
    );
  }

  return (
    <LegacyHintLadder
      slug={slug}
      totalHints={totalHints}
      initiallyRevealed={initiallyRevealed}
      signedIn={signedIn}
    />
  );
}

function PaidHintLadder({
  slug,
  signedIn,
  initialBalance,
  initialHints,
}: {
  slug: string;
  signedIn: boolean;
  initialBalance: number;
  initialHints: PaidHintSlot[];
}) {
  const [balance, setBalance] = useState(initialBalance);
  const [hints, setHints] = useState<PaidHintSlot[]>(initialHints);
  const [confirmingLevel, setConfirmingLevel] = useState<number | null>(null);
  const [expandedLevels, setExpandedLevels] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pendingLevel, setPendingLevel] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  function handleUnlock(hint: PaidHintSlot) {
    setError(null);
    setPendingLevel(hint.level);
    startTransition(async () => {
      const result = await unlockPaidHintAction(slug, hint.level);
      setPendingLevel(null);
      setConfirmingLevel(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setBalance(result.data.balance);
      setHints((prev) =>
        prev.map((h) =>
          h.level === hint.level
            ? { ...h, purchased: true, body: result.data.body }
            : h
        )
      );
      setExpandedLevels((prev) =>
        prev.includes(hint.level) ? prev : [...prev, hint.level]
      );
    });
  }

  function toggleExpanded(level: number) {
    setExpandedLevels((prev) =>
      prev.includes(level) ? prev.filter((l) => l !== level) : [...prev, level]
    );
  }

  return (
    <section aria-labelledby="hints" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="hints" className="flex items-center gap-2 text-sm font-semibold">
          <Lightbulb className="text-warning size-4" aria-hidden="true" />
          Progressive hints
        </h2>
        {signedIn && <EpiBitsBadge balance={balance} />}
      </div>

      {!signedIn && (
        <p className="text-muted-foreground flex items-center gap-2 text-xs">
          <Lock className="size-3.5" aria-hidden="true" />
          Sign in to unlock progressive hints with EpiBits (EB).
        </p>
      )}

      <div className="space-y-2.5">
        {hints.map((hint) => {
          const isExpanded = expandedLevels.includes(hint.level);
          const isConfirming = confirmingLevel === hint.level;
          const canAfford = balance >= hint.cost;

          return (
            <div
              key={hint.level}
              className="rounded-lg border border-border bg-card p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold">
                    Hint {hint.level} · {hint.label}
                  </p>
                  <p className="text-[0.7rem] text-muted-foreground">
                    {!hint.hasContent
                      ? "Not published yet"
                      : hint.purchased
                        ? "Unlocked — free to view anytime"
                        : `${hint.cost} EB to unlock`}
                  </p>
                </div>

                {!hint.hasContent ? (
                  <span className="rounded-full border border-border px-2 py-0.5 text-[0.68rem] text-muted-foreground">
                    Unavailable
                  </span>
                ) : hint.purchased ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => toggleExpanded(hint.level)}
                  >
                    <Check className="size-3.5 text-success" aria-hidden="true" />
                    {isExpanded ? "Hide" : "View hint"}
                  </Button>
                ) : signedIn ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pending || isConfirming}
                    onClick={() => {
                      setError(null);
                      setConfirmingLevel(hint.level);
                    }}
                  >
                    <Lock className="size-3" aria-hidden="true" />
                    Unlock ({hint.cost} EB)
                  </Button>
                ) : null}
              </div>

              {isConfirming && !hint.purchased && (
                <div className="mt-3 rounded-md border border-warning/30 bg-warning/5 p-3 text-xs">
                  {canAfford ? (
                    <div className="space-y-2">
                      <p className="text-foreground">
                        Spend <strong>{hint.cost} EB</strong> to unlock Hint{" "}
                        {hint.level}? Balance after:{" "}
                        <strong className="font-mono tabular-nums">
                          {balance - hint.cost} EB
                        </strong>
                        . Once unlocked, it stays free to reopen.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={pending && pendingLevel === hint.level}
                          onClick={() => handleUnlock(hint)}
                        >
                          {pending && pendingLevel === hint.level && (
                            <Loader2
                              className="size-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          )}
                          Confirm unlock ({hint.cost} EB)
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={pending}
                          onClick={() => setConfirmingLevel(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-muted-foreground">
                        Need <strong className="text-foreground">{hint.cost} EB</strong>{" "}
                        (you have{" "}
                        <strong className="text-foreground">{balance} EB</strong>). Solve
                        a previously unsolved problem to earn{" "}
                        <strong className="text-foreground">+1 EB</strong>.
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmingLevel(null)}
                      >
                        Close
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {hint.purchased && isExpanded && hint.body && (
                <div className="border-warning/25 bg-warning/5 mt-3 rounded-md border p-3">
                  <p className="text-muted-foreground text-sm leading-relaxed whitespace-pre-wrap">
                    {hint.body}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {error && (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      )}
    </section>
  );
}

function LegacyHintLadder({
  slug,
  totalHints,
  initiallyRevealed,
  signedIn,
}: {
  slug: string;
  totalHints: number;
  initiallyRevealed: number;
  signedIn: boolean;
}) {
  const [revealed, setRevealed] = useState<{ index: number; body: string }[]>([]);
  const [count, setCount] = useState(initiallyRevealed);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (totalHints === 0) return null;

  const remaining = totalHints - revealed.length;

  function next() {
    setError(null);
    startTransition(async () => {
      const result = await revealHintAction(slug);
      if (result.ok) {
        setRevealed((previous) => [
          ...previous,
          { index: result.data.index, body: result.data.body },
        ]);
        setCount(result.data.index);
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <section aria-labelledby="hints" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="hints" className="flex items-center gap-2 text-sm font-semibold">
          <Lightbulb className="text-warning size-4" aria-hidden="true" />
          Hints
        </h2>
        <span className="text-muted-foreground text-xs tabular-nums">
          {revealed.length}/{totalHints}
        </span>
      </div>

      {count > 0 && revealed.length === 0 && (
        <p className="text-muted-foreground text-xs">
          You opened {count} hint{count === 1 ? "" : "s"} on a previous visit.
          They are not shown automatically — try again before reopening them.
        </p>
      )}

      {revealed.map((hint) => (
        <div
          key={hint.index}
          className="border-warning/25 bg-warning/5 rounded-md border p-3"
        >
          <p className="text-warning text-[0.68rem] font-medium tracking-wider uppercase">
            Hint {hint.index}
          </p>
          <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">
            {hint.body}
          </p>
        </div>
      ))}

      {!signedIn ? (
        <p className="text-muted-foreground flex items-center gap-2 text-xs">
          <Lock className="size-3.5" aria-hidden="true" />
          Sign in to open hints.
        </p>
      ) : remaining > 0 ? (
        <Button variant="outline" size="sm" onClick={next} disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {revealed.length === 0 ? "Show a hint" : "Next hint"}
          <span className="text-muted-foreground ml-1 text-xs">({remaining} left)</span>
        </Button>
      ) : (
        <p className="text-muted-foreground text-xs">
          That is every hint. If you are still stuck, the solution below walks
          through the reasoning.
        </p>
      )}

      {error && (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      )}
    </section>
  );
}
