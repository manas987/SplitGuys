import { ChevronDown } from "lucide-react";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

export const inputStyles =
  "h-12 w-full rounded-md bg-bg-subtle px-4 text-[15px] text-text outline-none transition placeholder:text-muted focus:bg-surface focus:ring-2 focus:ring-accent";
export const pillStyles =
  "h-9 rounded-full border border-border bg-surface px-3.5 text-[13px] font-semibold text-text outline-none focus:ring-2 focus:ring-accent";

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

/** Native select with one shared chevron, so every select looks the same (audit #6). `pill` = chip-sized. */
export const Select = ({ className, pill, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { pill?: boolean }) => (
  <span className={cn("relative inline-flex", !pill && "w-full")}>
    <select className={cn(pill ? pillStyles : inputStyles, "cursor-pointer appearance-none", pill ? "pr-8" : "pr-10", className)} {...p} />
    <ChevronDown aria-hidden className={cn("pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-muted", pill ? "right-2.5" : "right-4")} />
  </span>
);
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea className={cn(inputStyles, "h-auto min-h-24 py-3", className)} {...p} />
);

export function FormError({ children, testId }: { children: ReactNode; testId?: string }) {
  if (!children) return null;
  return <p role="alert" data-testid={testId} className="rounded-md bg-danger-bg px-4 py-2.5 text-[13px] text-danger">{children}</p>;
}
