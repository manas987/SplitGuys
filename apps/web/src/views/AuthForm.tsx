"use client";
// Passwordless sign-in, one page: email → 6-digit code (+ name the first time) → signed in.
// Redirect target is ?next= via safeNext (no open redirect). Validation is ours (noValidate): inline errors.
import { isApiError } from "@repo/api-client";
import { useAuthStart, useVerifyCode } from "@repo/api-client/react";
import { waitText } from "@repo/core";
import { toast } from "../lib/toast";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "../components/ui/button";
import { Field, FormError, Input } from "../components/ui/field";
import { safeNext } from "../lib/format";
import { Email } from "@repo/validator";

// The server's own schema: a looser regex let through addresses the API then rejects with a generic error.
const validEmail = (s: string) => Email.safeParse(s).success;

export const wait = waitText; // "in 24 hours", not "in 1440 minutes" (hunt #51)

export function authMessage(e: unknown): string | undefined {
  if (!e) return undefined;
  if (isApiError(e, "INVALID_CODE")) return "That code is wrong or has expired.";
  if (isApiError(e, "NAME_REQUIRED")) return "Enter your name.";
  if (isApiError(e, "RATE_LIMITED")) return `Too many attempts. Try again ${wait(e.retryAfterSec)}.`;
  if (isApiError(e, "VALIDATION_ERROR")) return "Check your details and try again.";
  if (isApiError(e)) return "Something went wrong on our side. Try again in a minute."; // the server answered
  return "Couldn't reach the server. Try again.";
}

export function AuthForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [email, setEmail] = useState(params.get("email") ?? ""); // invite emails link here with the address
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string>();
  const start = useAuthStart();
  const verify = useVerifyCode();
  const addr = email.trim().toLowerCase();
  const [sent, setSent] = useState<{ newUser: boolean; to: string }>(); // kept across resends; `to` = where the code went
  const newUser = sent?.newUser ?? false;

  const send = () => {
    if (start.isPending || verify.isPending) return; // a resend mid sign-in would drop the sign-in (hunt #49)
    verify.reset();
    setCode("");
    const to = sent?.to ?? addr; // the address typed when sending, even if edited while it was in flight
    const resend = !!sent;
    start.mutate({ email: to }, { onSuccess: (r) => { setSent({ ...r, to }); if (resend) toast("New code sent"); } }); // hunt #50
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (start.isPending || verify.isPending) return;
    setProblem(undefined);
    if (!sent) {
      if (!validEmail(addr)) return setProblem(addr ? "Enter a valid email address." : "Enter your email.");
      return send();
    }
    if (!/^\d{6}$/.test(code)) return setProblem("Enter the 6-digit code.");
    if (newUser && !name.trim()) return setProblem("Enter your name.");
    verify.mutate({ email: sent.to, code, name: newUser ? name.trim() : undefined, client: "web" }, { onSuccess: () => router.replace(next) });
  };
  const err = authMessage(verify.error ?? start.error);

  return (
    <div>
      {!sent ? (
        <>
          <h2 className="font-display text-[40px] leading-[44px] tracking-[-0.01em]">Welcome.</h2>
          <p className="mt-2 text-muted">Sign in or create your account with just your email. No passwords.</p>
        </>
      ) : (
        <>
          <button type="button" data-testid="auth-back" onClick={() => { setSent(undefined); start.reset(); verify.reset(); setProblem(undefined); }}
            className="mb-6 text-[14px] font-semibold text-muted hover:text-text">← Use a different email</button>
          <h2 className="font-display text-[40px] leading-[44px] tracking-[-0.01em]">Check your email.</h2>
          <p className="mt-2 text-muted">
            We sent a 6-digit code to <span className="font-semibold text-text">{sent.to}</span>. It expires in 10 minutes.
          </p>
        </>
      )}
      <form noValidate className="mt-8 space-y-4" onSubmit={submit}>
        {!sent ? (
          <Field label="Email" error={problem}>
            <Input data-testid="auth-email" type="email" inputMode="email" autoComplete="email" autoFocus value={email}
              aria-invalid={Boolean(problem)} onChange={(e) => setEmail(e.target.value)} />
          </Field>
        ) : (
          <>
            <input type="email" autoComplete="username" value={sent.to} readOnly hidden />
            <Field label="Code" error={!newUser || code.length < 6 ? problem : undefined}>
              <Input data-testid="auth-code" inputMode="numeric" autoComplete="one-time-code" autoFocus value={code}
                className="text-center font-mono text-[22px] tracking-[0.4em]" onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} />
            </Field>
            {newUser && (
              <Field label="Your name" hint="New here: this is how friends will see you." error={code.length === 6 ? problem : undefined}>
                <Input data-testid="auth-name" autoComplete="name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
            )}
          </>
        )}
        <FormError testId="auth-error">{err}</FormError>
        <Button type="submit" size="lg" data-testid="auth-submit" loading={start.isPending || verify.isPending || verify.isSuccess} className="w-full" arrow>
          {!sent ? "Continue" : newUser ? "Create account" : "Sign in"}
        </Button>
        {sent && (
          <p className="text-center text-[14px] text-muted">
            Didn&apos;t get it?{" "}
            <button type="button" data-testid="auth-resend" disabled={start.isPending} onClick={send} className="font-semibold text-text underline-offset-4 hover:underline">
              Send a new code
            </button>
          </p>
        )}
      </form>
    </div>
  );
}
