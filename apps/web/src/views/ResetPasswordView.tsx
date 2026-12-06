"use client";
// /reset-password?token=…: the token is read once, kept in state, then stripped from the address bar.
import { isApiError } from "@repo/api-client";
import { useResetPassword } from "@repo/api-client/react";
import { ResetPassword } from "@repo/validator";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, buttonStyles } from "../components/ui/button";
import { Field, FormError, Input } from "../components/ui/field";
import { BackToLogin, wait } from "./ForgotPasswordView";

type Fields = { password: string; confirm: string };
const rules = ResetPassword.shape.password; // shared with the API

export function resetProblems({ password, confirm }: Fields): Partial<Fields> {
  if (!password) return { password: "Enter a new password." };
  const r = rules.safeParse(password);
  if (!r.success) return { password: password.length < 8 ? "Use at least 8 characters." : "Use 128 characters or fewer." };
  return password === confirm ? {} : { confirm: "Passwords don't match." };
}

/** "invalid" = show the invalid-link state instead of an inline error. */
export function resetMessage(e: unknown) {
  if (isApiError(e, "INVALID_RESET_TOKEN")) return "invalid";
  if (isApiError(e, "RATE_LIMITED")) return `Too many attempts. Try again ${wait(e.retryAfterSec)}.`;
  if (isApiError(e, "VALIDATION_ERROR")) return "Use 8 to 128 characters.";
  return "Couldn't reach the server. Try again.";
}

const Title = ({ children }: { children: string }) => <h2 className="font-serif text-[40px] leading-[44px] tracking-[-0.01em]">{children}</h2>;

export const ResetInvalid = () => (
  <div data-testid="reset-invalid">
    <Title>Link expired.</Title>
    <p role="alert" className="mt-3 text-muted">This link is invalid or has expired. Reset links work once, for 1 hour.</p>
    <p className="mt-6 text-center text-[14px]">
      <Link href="/forgot-password" className="font-semibold text-text underline-offset-4 hover:underline">Request a new link</Link>
    </p>
  </div>
);

export const ResetDone = () => (
  <div data-testid="reset-done">
    <Title>Password updated.</Title>
    <p role="status" className="mt-3 text-muted">You&apos;ve been signed out everywhere. Log in with your new password.</p>
    <Link href="/login" className={buttonStyles({ size: "lg", className: "mt-8 w-full" })}>Log in</Link>
  </div>
);

export function ResetPasswordView() {
  const params = useSearchParams();
  const [token] = useState(() => params.get("token"));
  const reset = useResetPassword();
  const [fields, setFields] = useState<Fields>({ password: "", confirm: "" });
  const [touched, setTouched] = useState<Partial<Record<keyof Fields, boolean>>>({});
  const [show, setShow] = useState(false);

  // Keep the token out of history, bookmarks and screenshots.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("token")) window.history.replaceState(null, "", "/reset-password");
  }, []);

  const msg = reset.error && resetMessage(reset.error);
  if (!token || msg === "invalid") return <ResetInvalid />;
  if (reset.isSuccess) return <ResetDone />;

  const problems = resetProblems(fields);
  const err = (k: keyof Fields) => (touched[k] ? problems[k] : undefined);
  const bind = (k: keyof Fields, testId: string) => ({
    "data-testid": testId,
    type: show ? "text" : "password",
    autoComplete: "new-password",
    maxLength: 128,
    value: fields[k],
    "aria-invalid": Boolean(err(k)),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setFields({ ...fields, [k]: e.target.value }),
    onBlur: () => fields[k] && setTouched({ ...touched, [k]: true }),
  });

  return (
    <div>
      <Title>Choose a new password.</Title>
      <p className="mt-2 text-muted">You&apos;ll be signed out on every device.</p>
      <form
        noValidate
        className="mt-8 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched({ password: true, confirm: true });
          if (!Object.keys(problems).length) reset.mutate({ token, password: fields.password });
        }}
      >
        <Field label="New password" error={err("password")} hint="8 to 128 characters.">
          <span className="relative block">
            <Input {...bind("password", "reset-password")} className="pr-12" />
            <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide passwords" : "Show passwords"} aria-pressed={show}
              className="absolute right-1 top-1/2 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:text-text">
              {show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
            </button>
          </span>
        </Field>
        <Field label="Confirm new password" error={err("confirm")}><Input {...bind("confirm", "reset-confirm")} /></Field>
        <FormError testId="reset-error">{msg}</FormError>
        <Button type="submit" size="lg" data-testid="reset-submit" loading={reset.isPending} className="w-full" arrow>Set new password</Button>
      </form>
      <BackToLogin />
    </div>
  );
}
