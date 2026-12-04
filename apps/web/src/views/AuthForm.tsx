"use client";
// Login + signup share this form. Redirect target comes from ?next= via safeNext (no open redirect).
import { isApiError } from "@repo/api-client";
import { useLogin, useSignup } from "@repo/api-client/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "../components/ui/button";
import { Field, Input } from "../components/ui/field";
import { safeNext } from "../lib/format";

function message(e: unknown, mode: "login" | "signup") {
  if (isApiError(e, "INVALID_CREDENTIALS")) return "That email and password don't match.";
  if (isApiError(e, "EMAIL_TAKEN")) return "An account with this email already exists.";
  if (isApiError(e, "RATE_LIMITED")) return "Too many attempts. Wait a minute and try again.";
  if (isApiError(e, "VALIDATION_ERROR")) return mode === "signup" ? "Check your details: passwords need at least 8 characters." : "Enter your email and password.";
  return "Couldn't reach the server. Try again.";
}

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const login = useLogin();
  const signup = useSignup();
  const m = mode === "login" ? login : signup;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const done = { onSuccess: () => router.replace(next) };

  return (
    <div>
      <h2 className="font-serif text-[40px] leading-[44px] tracking-[-0.01em]">{mode === "login" ? "Welcome back." : "Create your account."}</h2>
      <p className="mt-2 text-muted">{mode === "login" ? "Sign in to see who owes what." : "Free, open source, and calm about money."}</p>
      <form
        className="mt-8 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (mode === "login") login.mutate({ email, password, client: "web" }, done);
          else signup.mutate({ name, email, password, client: "web" }, done);
        }}
      >
        {mode === "signup" && (
          <Field label="Name"><Input data-testid="signup-name" autoComplete="name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        )}
        <Field label="Email"><Input data-testid={`${mode}-email`} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password">
          <Input data-testid={`${mode}-password`} type="password" required minLength={mode === "signup" ? 8 : 1} maxLength={128} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {m.error && <p data-testid={`${mode}-error`} role="alert" className="rounded-md bg-owe-bg px-4 py-2.5 text-[13px] text-danger">{message(m.error, mode)}</p>}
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
