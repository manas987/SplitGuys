"use client";
// /forgot-password. The API always answers 204, so the confirmation never reveals whether the account exists.
import { isApiError } from "@repo/api-client";
import { useForgotPassword } from "@repo/api-client/react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "../components/ui/button";
import { Field, FormError, Input } from "../components/ui/field";

export const wait = (sec?: number) =>
  !sec ? "in a little while" : sec < 60 ? `in ${sec} seconds` : `in ${Math.ceil(sec / 60)} minutes`;

export function forgotMessage(e: unknown) {
  if (isApiError(e, "RATE_LIMITED")) return `Too many reset requests. Try again ${wait(e.retryAfterSec)}.`;
  if (isApiError(e, "VALIDATION_ERROR")) return "Enter a valid email address.";
  return "Couldn't reach the server. Try again.";
}

export const BackToLogin = () => (
  <p className="mt-6 text-center text-[14px] text-muted">
    <Link href="/login" className="font-semibold text-text underline-offset-4 hover:underline">Back to sign in</Link>
  </p>
);

export const ForgotSent = () => (
  <div data-testid="forgot-sent">
    <h2 className="font-serif text-[40px] leading-[44px] tracking-[-0.01em]">Check your email.</h2>
    <p role="status" className="mt-3 text-muted">If an account exists for that email, we&apos;ve sent a reset link. It expires in 1 hour.</p>
    <BackToLogin />
  </div>
);

export function ForgotPasswordView() {
  const forgot = useForgotPassword();
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const problem = !email.trim() ? "Enter your email." : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? "Enter a valid email address." : undefined;

  if (forgot.isSuccess) return <ForgotSent />;
  return (
    <div>
      <h2 className="font-serif text-[40px] leading-[44px] tracking-[-0.01em]">Forgot your password?</h2>
      <p className="mt-2 text-muted">Enter your email and we&apos;ll send you a link to choose a new one.</p>
      <form
        noValidate
        className="mt-8 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (!problem) forgot.mutate({ email: email.trim() });
        }}
      >
        <Field label="Email" error={touched ? problem : undefined}>
          <Input data-testid="forgot-email" type="email" inputMode="email" autoComplete="email" value={email} aria-invalid={Boolean(touched && problem)}
            onChange={(e) => setEmail(e.target.value)} onBlur={() => email && setTouched(true)} />
        </Field>
        <FormError testId="forgot-error">{forgot.error && forgotMessage(forgot.error)}</FormError>
        <Button type="submit" size="lg" data-testid="forgot-submit" loading={forgot.isPending} className="w-full" arrow>Send reset link</Button>
      </form>
      <BackToLogin />
    </div>
  );
}
