"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

import {
  resendOtpAction,
  verifyOtpAction,
  type OtpVerifyState,
} from "@/app/(auth)/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { route } from "@/lib/utils";

const INITIAL: OtpVerifyState = {};

export function OtpVerifyForm({
  maskedEmail,
  next,
  initialCooldownSeconds,
  isOAuthPending,
}: {
  maskedEmail: string;
  next: string;
  initialCooldownSeconds: number;
  isOAuthPending: boolean;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(verifyOtpAction, INITIAL);
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [cooldown, setCooldown] = useState(initialCooldownSeconds);
  const [resending, setResending] = useState(false);
  const [resendMsg, setResendMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(
    null
  );
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  // Complete OAuth session upgrade once the DB challenge is consumed.
  useEffect(() => {
    if (!state.oauthCompleted || !isOAuthPending) return;
    let active = true;
    fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: { mfaCompleted: true } }),
    })
      .finally(() => {
        if (active) {
          router.replace(route(state.redirectTo || next || "/dashboard"));
          router.refresh();
        }
      });
    return () => {
      active = false;
    };
  }, [state.oauthCompleted, state.redirectTo, isOAuthPending, next, router]);

  function handleChange(idx: number, raw: string) {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      setDigits((prev) => prev.map((d, i) => (i === idx ? "" : d)));
      return;
    }
    if (cleaned.length > 1) {
      const nextDigits = [...digits];
      for (let i = 0; i < cleaned.length && idx + i < 6; i++) {
        nextDigits[idx + i] = cleaned[i]!;
      }
      setDigits(nextDigits);
      const focusIdx = Math.min(5, idx + cleaned.length - 1);
      refs.current[focusIdx]?.focus();
      return;
    }
    setDigits((prev) => prev.map((d, i) => (i === idx ? cleaned : d)));
    if (idx < 5) refs.current[idx + 1]?.focus();
  }

  function handleKeyDown(idx: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[idx] && idx > 0) {
      refs.current[idx - 1]?.focus();
    }
  }

  async function handleResend() {
    setResending(true);
    setResendMsg(null);
    try {
      const res = await resendOtpAction();
      if (res.info) {
        setResendMsg({ kind: "ok", text: res.info });
        setCooldown(60);
        setDigits(["", "", "", "", "", ""]);
        refs.current[0]?.focus();
      } else if (res.error) {
        setResendMsg({ kind: "err", text: res.error });
      }
    } finally {
      setResending(false);
    }
  }

  const code = digits.join("");

  return (
    <div className="space-y-6">
      <header className="space-y-1.5 text-center">
        <h1 className="tracking-headline text-2xl font-bold">Verify your identity</h1>
        <p className="text-sm text-muted-foreground">
          We sent a 6-digit verification code from{" "}
          <span className="font-medium text-foreground">info@techepitome.in</span> to{" "}
          <span className="font-mono font-medium text-foreground">{maskedEmail}</span>.
        </p>
      </header>

      {state.error && (
        <Alert variant="destructive" role="alert">
          <AlertCircle className="size-4" />
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      {resendMsg && (
        <Alert variant={resendMsg.kind === "ok" ? "success" : "destructive"} role="status">
          {resendMsg.kind === "ok" ? (
            <CheckCircle2 className="size-4" />
          ) : (
            <AlertCircle className="size-4" />
          )}
          <AlertDescription>{resendMsg.text}</AlertDescription>
        </Alert>
      )}

      <form action={action} className="space-y-5">
        <input type="hidden" name="next" value={next} />
        <input type="hidden" name="code" value={code} />

        <div className="flex justify-center gap-2" role="group" aria-label="6-digit code">
          {digits.map((digit, idx) => (
            <input
              key={idx}
              ref={(el) => {
                refs.current[idx] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete={idx === 0 ? "one-time-code" : "off"}
              maxLength={6}
              value={digit}
              onChange={(e) => handleChange(idx, e.target.value)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              aria-label={`Digit ${idx + 1}`}
              className="h-12 w-11 rounded-md border border-input bg-background text-center font-mono text-lg font-semibold focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
            />
          ))}
        </div>

        <Button type="submit" className="h-10 w-full" disabled={pending || code.length !== 6}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {pending ? "Verifying…" : "Verify"}
        </Button>
      </form>

      <div className="flex flex-col items-center gap-2 text-center text-xs text-muted-foreground">
        <button
          type="button"
          onClick={handleResend}
          disabled={cooldown > 0 || resending}
          className="font-medium text-brand-300 underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
        >
          {resending
            ? "Sending new code…"
            : cooldown > 0
              ? `Resend code in ${cooldown}s`
              : "Resend verification code"}
        </button>
        <p>Codes expire in 5 minutes and can be used once.</p>
        <Link href="/login" className="underline underline-offset-2 hover:text-foreground">
          Use a different account
        </Link>
      </div>
    </div>
  );
}
