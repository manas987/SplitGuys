import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";
import { inputStyles } from "./styles";

export { inputStyles, pillStyles } from "./styles";

export function Field({ label, error, hint, children, className }: { label: string; error?: string | null; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-[13px] text-muted">{label}</span>
      {children}
      {error ? <span role="alert" className="mt-1 block text-[13px] text-danger">{error}</span> : hint && <span className="mt-1 block text-[13px] text-muted">{hint}</span>}
    </label>
  );
}

export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input className={cn(inputStyles, className)} {...p} />;

export { Select } from "./select";

export function FormError({ children, testId }: { children: ReactNode; testId?: string }) {
  if (!children) return null;
  return <p role="alert" data-testid={testId} className="rounded-md bg-danger-bg px-4 py-2.5 text-[13px] text-danger">{children}</p>;
}
