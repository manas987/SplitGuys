"use client";
// Login + signup share this form. Redirect target comes from ?next= via safeNext (no open redirect).
// Validation is ours (noValidate): inline errors under each field on blur and submit, never browser bubbles.
import { isApiError } from "@repo/api-client";
import { useLogin, useSignup } from "@repo/api-client/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Button } from "../components/ui/button";
import { Field, FormError, Input } from "../components/ui/field";
import { authProblems, safeNext } from "../lib/format";

function message(e: unknown, mode: "login" | "signup") {
  if (isApiError(e, "INVALID_CREDENTIALS")) return "That email and password don't match.";
  if (isApiError(e, "EMAIL_TAKEN")) return "An account with this email already exists.";
  if (isApiError(e, "RATE_LIMITED")) return "Too many attempts. Wait a minute and try again.";
  if (isApiError(e, "VALIDATION_ERROR")) return mode === "signup" ? "Check your details: passwords need at least 8 characters." : "Enter your email and password.";
  return "Couldn't reach the server. Try again.";
}

type Key = "name" | "email" | "password";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const login = useLogin();
  const signup = useSignup();
  const m = mode === "login" ? login : signup;
  const [fields, setFields] = useState({ name: "", email: "", password: "" });
  const [touched, setTouched] = useState<Partial<Record<Key, boolean>>>({});
  const [show, setShow] = useState(false);
  const problems = authProblems(mode, fields);
  const err = (k: Key) => (touched[k] ? problems[k] : undefined);
  const bind = (k: Key) => ({
    value: fields[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setFields({ ...fields, [k]: e.target.value }),
    onBlur: () => fields[k] && setTouched({ ...touched, [k]: true }),
    "aria-invalid": Boolean(err(k)),
  });
  const done = { onSuccess: () => router.replace(next) };

  return (
    <div>
      <h2 className="font-serif text-[40px] leading-[44px] tracking-[-0.01em]">{mode === "login" ? "Welcome back." : "Create your account."}</h2>
      <p className="mt-2 text-muted">{mode === "login" ? "Sign in to see who owes what." : "Free, open source, and calm about money."}</p>
      <form
        noValidate
        className="mt-8 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched({ name: true, email: true, password: true });
          if (Object.keys(problems).length) return;
          const { name, email, password } = fields;
          if (mode === "login") login.mutate({ email: email.trim(), password, client: "web" }, done);
          else signup.mutate({ name: name.trim(), email: email.trim(), password, client: "web" }, done);
        }}
      >
        {mode === "signup" && (
          <Field label="Name" error={err("name")}><Input data-testid="signup-name" autoComplete="name" maxLength={100} {...bind("name")} /></Field>
        )}
        <Field label="Email" error={err("email")}><Input data-testid={`${mode}-email`} type="email" inputMode="email" autoComplete="email" {...bind("email")} /></Field>
        <Field label="Password" error={err("password")} hint={mode === "signup" ? "At least 8 characters." : undefined}>
          <span className="relative block">
            <Input data-testid={`${mode}-password`} type={show ? "text" : "password"} maxLength={128} autoComplete={mode === "login" ? "current-password" : "new-password"} className="pr-12" {...bind("password")} />
            <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}
              className="absolute right-1 top-1/2 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:text-text">
              {show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
            </button>
          </span>
        </Field>
        {mode === "login" && (
          <p className="-mt-1 text-right text-[13px]">
            <Link href="/forgot-password" className="text-muted underline-offset-4 hover:text-text hover:underline">Forgot password?</Link>
          </p>
        )}
        <FormError testId={`${mode}-error`}>{m.error && message(m.error, mode)}</FormError>
        <Button type="submit" size="lg" data-testid={`${mode}-submit`} loading={m.isPending || m.isSuccess} className="w-full" arrow>
          {mode === "login" ? "Sign in" : "Create account"}
        </Button>
      </form>
      <p className="mt-6 text-center text-[14px] text-muted">
        {mode === "login" ? "New here? " : "Already have an account? "}
        <Link href={mode === "login" ? `/signup${next !== "/dashboard" ? `?next=${encodeURIComponent(next)}` : ""}` : "/login"} className="font-semibold text-text underline-offset-4 hover:underline">
          {mode === "login" ? "Create an account" : "Sign in"}
        </Link>
      </p>
    </div>
  );
}
